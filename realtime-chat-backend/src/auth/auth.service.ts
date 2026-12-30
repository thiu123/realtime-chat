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

import { ConversationsService } from '../conversations/conversations.service';
import { CreateUserDto } from '../users/dto/create-user.dto';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { REFRESH_REUSE_GRACE_MS, REFRESH_TOKEN_TTL_MS } from './auth.constants';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshToken } from './entities/refresh-token.entity';
import { JwtPayload } from './interfaces/jwt-payload.interface';

const SALT_ROUNDS = 10;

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
    private readonly conversationsService: ConversationsService,
  ) {}

  async signup(createUserDto: CreateUserDto) {
    const existingUser = await this.usersService.findByEmail(
      createUserDto.email,
    );
    if (existingUser) {
      throw new ConflictException('Email đã được sử dụng');
    }

    const user = await this.usersService.create({
      email: createUserDto.email,
      name: createUserDto.name?.trim() || createUserDto.email.split('@')[0],
      password: await bcrypt.hash(createUserDto.password, SALT_ROUNDS),
    });
    await this.conversationsService.joinDefaultChannel(user.id);

    return this.buildAuthResponse(user);
  }

  async login({ email, password }: LoginDto) {
    const user = await this.usersService.findByEmail(email);

    // Cùng một thông báo cho cả hai trường hợp để không lộ email nào đã tồn tại.
    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    return this.buildAuthResponse(user);
  }

  // Refresh token chỉ dùng được một lần (xoay vòng): dùng xong là thu hồi.
  async refresh(rawToken: string) {
    const stored = await this.refreshTokenRepository.findOne({
      where: { tokenHash: hashToken(rawToken) },
    });
    if (!stored) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    if (stored.revokedAt) {
      // Trong cửa sổ ngắn coi là hai tab đổi cùng lúc; quá thì nghi bị đánh cắp, thu hồi hết phiên.
      if (Date.now() - stored.revokedAt.getTime() > REFRESH_REUSE_GRACE_MS) {
        await this.revokeAllRefreshTokens(stored.userId);
      }
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn');
    }

    // Update có điều kiện revokedAt IS NULL để chỉ một trong hai request đồng thời thắng.
    const revoked = await this.refreshTokenRepository.update(
      { id: stored.id, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    if (!revoked.affected) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    const user = await this.usersService.findById(stored.userId);
    if (!user) {
      throw new UnauthorizedException('Phiên đăng nhập không hợp lệ');
    }

    return this.buildAuthResponse(user);
  }

  async logout(rawToken: string) {
    await this.refreshTokenRepository.update(
      { tokenHash: hashToken(rawToken), revokedAt: IsNull() },
      { revokedAt: new Date() },
    );

    return { message: 'Đã đăng xuất' };
  }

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

  async deleteAccount(userId: string, dto: DeleteAccountDto) {
    const user = await this.usersService.findByIdWithPassword(userId);
    if (!user) {
      throw new UnauthorizedException();
    }

    // Trả 400 chứ không phải 401, cùng lý do với changePassword.
    if (!(await bcrypt.compare(dto.password, user.password))) {
      throw new BadRequestException('Mật khẩu không đúng');
    }

    // Rời channel trước: lỗi giữa chừng thì tài khoản vẫn còn để thử lại.
    await this.conversationsService.leaveAllChannels(userId);
    await this.usersService.anonymize(userId);

    return { message: 'Đã xoá tài khoản' };
  }

  // Token còn hạn của tài khoản đã xoá cũng bị từ chối, cả REST lẫn WebSocket.
  async validateUser(userId: string) {
    const user = await this.usersService.findById(userId);

    return user && !user.deletedAt ? user : null;
  }

  private revokeAllRefreshTokens(userId: string) {
    return this.refreshTokenRepository.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  private async issueRefreshToken(userId: string) {
    const token = randomBytes(48).toString('base64url');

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
