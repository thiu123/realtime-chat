import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Repository } from 'typeorm';

import { CreateUserDto } from './dto/create-user.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './entities/user.entity';

/** Các cột được lấy ra khi trả user cho client: cố ý KHÔNG có password. */
const PUBLIC_FIELDS = {
  id: true,
  name: true,
  email: true,
  avatar: true,
  statusEmoji: true,
  statusText: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Giới hạn độ dài khớp với độ dài cột trong bảng users. */
const MAX_STATUS_EMOJI_LENGTH = 16;
const MAX_STATUS_TEXT_LENGTH = 100;

/**
 * Service = nơi chứa logic nghiệp vụ và thao tác với database.
 * Controller chỉ nhận request rồi gọi xuống service.
 */
@Injectable()
export class UsersService {
  constructor(
    // Repository = "cái cửa" để đọc/ghi bảng users: find, save, update, delete...
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /**
   * Tạo user mới.
   * Lưu ý: password truyền vào phải được hash sẵn (xem AuthService.signup).
   */
  create(createUserDto: CreateUserDto) {
    const user = this.userRepository.create({
      name: (createUserDto.name ?? '').trim(),
      email: createUserDto.email.trim(),
      password: createUserDto.password,
    });

    return this.userRepository.save(user);
  }

  /** Danh sách tất cả user (dùng để chọn người muốn nhắn tin). */
  findAll() {
    return this.userRepository.find({ select: PUBLIC_FIELDS });
  }

  /**
   * Tìm user theo id, trả về null nếu không có.
   * Dùng cho các luồng nội bộ cần tự xử lý trường hợp "không tìm thấy" (ví dụ: JWT).
   */
  async findById(id: string) {
    if (!isUUID(id)) {
      return null;
    }

    return this.userRepository.findOne({
      where: { id },
      select: PUBLIC_FIELDS,
    });
  }

  /** Giống findById nhưng ném lỗi 404 nếu không tìm thấy -> dùng cho REST API. */
  async findOne(id: string) {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    return user;
  }

  /**
   * Tìm user theo email. Kết quả CÓ kèm password vì AuthService cần nó để
   * so sánh mật khẩu khi đăng nhập. Cột password mặc định bị ẩn (`select: false`
   * ở entity) nên phải chọn rõ ở đây. Đừng trả kết quả này thẳng cho client.
   */
  findByEmail(email: string) {
    return this.userRepository.findOne({
      where: { email: email.trim() },
      select: { ...PUBLIC_FIELDS, password: true },
    });
  }

  /**
   * Giống findById nhưng CÓ kèm password (bản băm), để kiểm tra "mật khẩu hiện tại" khi
   * đổi mật khẩu. Đừng trả kết quả này thẳng cho client.
   */
  async findByIdWithPassword(id: string) {
    if (!isUUID(id)) {
      return null;
    }

    return this.userRepository.findOne({
      where: { id },
      select: { ...PUBLIC_FIELDS, password: true },
    });
  }

  /** Đổi mật khẩu. `passwordHash` phải được băm sẵn (xem AuthService.changePassword). */
  async updatePassword(id: string, passwordHash: string) {
    if (isUUID(id)) {
      await this.userRepository.update(id, { password: passwordHash });
    }
  }

  /**
   * Chỉ cho phép thao tác trên tài khoản của CHÍNH MÌNH.
   * `targetUserId` lấy từ URL (ai cũng gõ được), `currentUserId` lấy từ token (không giả được).
   */
  assertIsSelf(targetUserId: string, currentUserId: string) {
    if (targetUserId !== currentUserId) {
      throw new ForbiddenException('Bạn chỉ được sửa tài khoản của chính mình');
    }
  }

  /** Cập nhật thông tin user, trả về bản ghi sau khi sửa. */
  async update(id: string, updateUserDto: UpdateUserDto) {
    const changes: Partial<Pick<User, 'name' | 'avatar'>> = {};
    if (updateUserDto.name !== undefined) {
      changes.name = updateUserDto.name.trim();
    }
    if (updateUserDto.avatar !== undefined) {
      changes.avatar = updateUserDto.avatar;
    }

    // Không có gì để sửa thì chỉ cần kiểm tra user còn tồn tại.
    if (Object.keys(changes).length > 0 && isUUID(id)) {
      await this.userRepository.update(id, changes);
    }

    return this.findOne(id);
  }

  /**
   * Đổi trạng thái cá nhân. Gửi chuỗi rỗng (hoặc không gửi) để xoá trạng thái.
   *
   * Hàm này được gọi từ WebSocket, nơi dữ liệu KHÔNG đi qua ValidationPipe,
   * nên tự kiểm tra kiểu và độ dài ở đây.
   */
  async updateStatus(id: string, input: UpdateStatusDto | undefined) {
    const statusEmoji =
      typeof input?.statusEmoji === 'string' ? input.statusEmoji.trim() : '';
    const statusText =
      typeof input?.statusText === 'string' ? input.statusText.trim() : '';

    if (
      statusEmoji.length > MAX_STATUS_EMOJI_LENGTH ||
      statusText.length > MAX_STATUS_TEXT_LENGTH
    ) {
      throw new BadRequestException('Trạng thái quá dài');
    }

    // Chuỗi rỗng lưu thành null cho gọn.
    await this.userRepository.update(id, {
      statusEmoji: statusEmoji || null,
      statusText: statusText || null,
    });

    return this.findOne(id);
  }

  async remove(id: string) {
    const result = isUUID(id) ? await this.userRepository.delete(id) : null;
    if (!result?.affected) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    return { message: 'Đã xoá người dùng' };
  }
}
