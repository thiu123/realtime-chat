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

// Cố ý không có password.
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

const MAX_STATUS_EMOJI_LENGTH = 16;
const MAX_STATUS_TEXT_LENGTH = 100;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  create(createUserDto: CreateUserDto) {
    const user = this.userRepository.create({
      name: (createUserDto.name ?? '').trim(),
      email: createUserDto.email.trim(),
      password: createUserDto.password,
    });

    return this.userRepository.save(user);
  }

  findAll() {
    return this.userRepository.find({ select: PUBLIC_FIELDS });
  }

  async findById(id: string) {
    if (!isUUID(id)) {
      return null;
    }

    return this.userRepository.findOne({
      where: { id },
      select: PUBLIC_FIELDS,
    });
  }

  async findOne(id: string) {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    return user;
  }

  // Kèm password (entity để select: false nên phải chọn rõ); đừng trả thẳng cho client.
  findByEmail(email: string) {
    return this.userRepository.findOne({
      where: { email: email.trim() },
      select: { ...PUBLIC_FIELDS, password: true },
    });
  }

  // Kèm password; đừng trả thẳng cho client.
  async findByIdWithPassword(id: string) {
    if (!isUUID(id)) {
      return null;
    }

    return this.userRepository.findOne({
      where: { id },
      select: { ...PUBLIC_FIELDS, password: true },
    });
  }

  async updatePassword(id: string, passwordHash: string) {
    if (isUUID(id)) {
      await this.userRepository.update(id, { password: passwordHash });
    }
  }

  // targetUserId lấy từ URL (giả được), currentUserId lấy từ token.
  assertIsSelf(targetUserId: string, currentUserId: string) {
    if (targetUserId !== currentUserId) {
      throw new ForbiddenException('Bạn chỉ được sửa tài khoản của chính mình');
    }
  }

  async update(id: string, updateUserDto: UpdateUserDto) {
    const changes: Partial<Pick<User, 'name' | 'avatar'>> = {};
    if (updateUserDto.name !== undefined) {
      changes.name = updateUserDto.name.trim();
    }
    if (updateUserDto.avatar !== undefined) {
      changes.avatar = updateUserDto.avatar;
    }

    if (Object.keys(changes).length > 0 && isUUID(id)) {
      await this.userRepository.update(id, changes);
    }

    return this.findOne(id);
  }

  // Gọi từ WebSocket, dữ liệu không qua ValidationPipe nên tự kiểm tra ở đây.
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
