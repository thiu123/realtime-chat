import { createHash, randomBytes } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { IsNull, LessThan, Repository } from 'typeorm';

import { CreateUserDto } from '../users/dto/create-user.dto';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { REFRESH_REUSE_GRACE_MS, REFRESH_TOKEN_TTL_MS } from './auth.constants';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshToken } from './entities/refresh-token.entity';
import { JwtPayload } from './interfaces/jwt-payload.interface';

/** Số vòng băm của bcrypt: càng lớn càng chậm và càng khó bị dò mật khẩu. */
const SALT_ROUNDS = 10;

/** Băm refresh token trước khi lưu/tra database. Token là chuỗi ngẫu nhiên dài nên sha256 là đủ (không cần bcrypt chậm). */
function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    @InjectRepository(RefreshToken)
    private readonly refreshTokenRepository: Repository<RefreshToken>,
  ) {}

  /** Đăng ký tài khoản mới rồi đăng nhập luôn (trả về token). */
  async signup(createUserDto: CreateUserDto) {
    const existingUser = await this.usersService.findByEmail(
      createUserDto.email,
    );
    if (existingUser) {
      throw new ConflictException('Email đã được sử dụng');
    }

    const user = await this.usersService.create({
      email: createUserDto.email,
      // Không nhập tên thì lấy tạm phần trước dấu @ của email.
      name: createUserDto.name?.trim() || createUserDto.email.split('@')[0],
      // Luôn hash mật khẩu trước khi lưu vào database.
      password: await bcrypt.hash(createUserDto.password, SALT_ROUNDS),
    });

    return this.buildAuthResponse(user);
  }

  /** Đăng nhập bằng email + mật khẩu. */
  async login({ email, password }: LoginDto) {
    const user = await this.usersService.findByEmail(email);

    // Sai email hay sai mật khẩu đều trả về cùng một thông báo,
    // để người lạ không dò được email nào đã tồn tại trong hệ thống.
    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    return this.buildAuthResponse(user);
  }

  /**
   * Đổi refresh token lấy một cặp token MỚI (access + refresh).
   *
   * Refresh token chỉ dùng được MỘT lần ("xoay vòng"): dùng xong là bị thu hồi và client
   * phải lưu token mới. Nhờ vậy token bị đánh cắp có tác dụng rất ngắn: ai dùng trước thì
   * người còn lại bị từ chối, và việc dùng lại token cũ lộ ra ngay.
   */
  async refresh(rawToken: string) {
    const stored = await this.refreshTokenRepository.findOne({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (!stored) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    if (stored.revokedAt) {
      // Token đã dùng rồi mà vẫn có người đưa lại. Hai tab cùng đổi một lúc cũng ra
      // tình huống này (tab thua cuộc), nên trong một khoảng ngắn chỉ từ chối.
      // Lâu hơn thế thì rất có thể token đã bị đánh cắp: thu hồi hết phiên của người này.
      if (Date.now() - stored.revokedAt.getTime() > REFRESH_REUSE_GRACE_MS) {
        await this.revokeAllRefreshTokens(stored.userId);
      }
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    }

    // Thu hồi token cũ bằng MỘT câu update có điều kiện `revokedAt IS NULL`: hai request
    // đến cùng lúc thì chỉ một cái được `affected = 1`, cái còn lại bị từ chối.
    const revoked = await this.refreshTokenRepository.update(
      { id: stored.id, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    if (!revoked.affected) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    const user = await this.usersService.findById(stored.userId);
    if (!user) {
      // User đã bị xoá khỏi database.
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    return this.buildAuthResponse(user);
  }

  /**
   * Đăng xuất: thu hồi refresh token này. Luôn báo thành công kể cả khi token lạ hoặc
   * đã thu hồi, để client xoá phiên ở máy mình mà không cần xử lý lỗi.
   */
  async logout(rawToken: string) {
    await this.refreshTokenRepository.update(
      { tokenHash: hashToken(rawToken), revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    return { message: 'Đã đăng xuất' };
  }

  /**
   * Đổi mật khẩu. Thu hồi MỌI refresh token cũ (các thiết bị khác phải đăng nhập lại khi
   * access token của họ hết hạn, tối đa 15 phút), rồi cấp cặp token mới cho phiên hiện tại.
   */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user) {
      throw new UnauthorizedException();
    }

    // Trả 400 chứ không phải 401: client coi 401 là "phiên hết hạn" và sẽ tự đăng xuất.
    if (!(await bcrypt.compare(dto.currentPassword, user.password))) {
      throw new BadRequestException('Mật khẩu hiện tại không đúng');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại');
    }

    await this.usersService.updatePassword(
      user.id,
      await bcrypt.hash(dto.newPassword, SALT_ROUNDS),
    );
    await this.revokeAllRefreshTokens(user.id);

    // Chỉ trả các cột công khai, không kèm password.
    const publicUser = await this.usersService.findOne(user.id);

    return this.buildAuthResponse(publicUser);
  }

  /** JwtStrategy gọi hàm này để lấy thông tin user từ id nằm trong token. */
  validateUser(userId: string) {
    return this.usersService.findById(userId);
  }

  /** Thu hồi mọi refresh token còn hiệu lực của một user. */
  private revokeAllRefreshTokens(userId: string) {
    return this.refreshTokenRepository.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  /**
   * Tạo refresh token mới: chuỗi ngẫu nhiên 48 byte (384 bit) trả cho client, còn database
   * chỉ giữ bản băm của nó.
   */
  private async issueRefreshToken(userId: string) {
    const token = randomBytes(48).toString('base64url');

    // Tiện tay dọn các token đã hết hạn để bảng không phình mãi.
    await this.refreshTokenRepository.delete({
      expiresAt: LessThan(new Date()),
    });

    await this.refreshTokenRepository.save(
      this.refreshTokenRepository.create({
        userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      }),
    );

    return token;
  }

  /**
   * Ký token và chuẩn hoá dữ liệu trả về cho client.
   * Tách riêng vì signup, login, refresh và đổi mật khẩu đều cần kết quả giống hệt nhau.
   */
  private async buildAuthResponse(user: User) {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
    };

    return {
      access_token: this.jwtService.sign(payload),
      refresh_token: await this.issueRefreshToken(user.id),
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar ?? '',
        statusEmoji: user.statusEmoji ?? '',
        statusText: user.statusText ?? '',
      },
    };
  }
}
