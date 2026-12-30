import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { IsNull, Like, Repository } from 'typeorm';

import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { MessageBookmark } from '../bookmarks/entities/message-bookmark.entity';
import { UserBlock } from '../moderation/entities/user-block.entity';
import {
  getExtension,
  isImageExtension,
  isUploadUrl,
  saveBase64Image,
} from '../uploads/uploads.constants';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User } from './entities/user.entity';
import { UserEvents } from './user-events';

// Cố ý không có password.
const PUBLIC_FIELDS = {
  id: true,
  name: true,
  email: true,
  avatar: true,
  statusEmoji: true,
  statusText: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

const MAX_STATUS_EMOJI_LENGTH = 16;
const MAX_STATUS_TEXT_LENGTH = 100;
const DELETED_USER_NAME = 'Deleted user';

@Injectable()
export class UsersService implements OnModuleInit {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly userEvents: UserEvents,
  ) {}

  async onModuleInit() {
    await this.moveBase64AvatarsToFiles();
  }

  create(createUserDto: CreateUserDto) {
    const user = this.userRepository.create({
      name: (createUserDto.name ?? '').trim(),
      email: createUserDto.email.trim(),
      password: createUserDto.password,
    });

    return this.userRepository.save(user);
  }

  findAll() {
    return this.userRepository.find({
      where: { deletedAt: IsNull() },
      select: PUBLIC_FIELDS,
    });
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
      const name = updateUserDto.name.trim();
      if (!name) {
        throw new BadRequestException('Tên không được để trống');
      }
      changes.name = name;
    }
    if (updateUserDto.avatar !== undefined) {
      const { avatar } = updateUserDto;
      // Chuỗi rỗng là gỡ ảnh đại diện.
      if (
        avatar &&
        !(isUploadUrl(avatar) && isImageExtension(getExtension(avatar)))
      ) {
        throw new BadRequestException(
          'Ảnh đại diện phải được tải lên qua /api/uploads',
        );
      }
      changes.avatar = avatar || null;
    }

    if (Object.keys(changes).length > 0 && isUUID(id)) {
      await this.userRepository.update(id, changes);
    }

    const user = await this.findOne(id);
    this.userEvents.emitUpdated(user);

    return user;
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

  // Giữ lại dòng user để tin nhắn cũ còn người gửi; chỉ xoá thông tin cá nhân và dữ liệu riêng tư.
  async anonymize(id: string) {
    if (!isUUID(id)) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    await this.userRepository.manager.transaction(async (manager) => {
      await manager.delete(RefreshToken, { userId: id });
      await manager.delete(MessageBookmark, { userId: id });
      await manager.delete(UserBlock, { blockerId: id });
      await manager.delete(UserBlock, { blockedId: id });
      await manager.update(User, id, {
        name: DELETED_USER_NAME,
        // Email là cột duy nhất nên phải đổi đi để người đó đăng ký lại được.
        email: `deleted-${id}@deleted.invalid`,
        password: '',
        avatar: null,
        statusEmoji: null,
        statusText: null,
        deletedAt: new Date(),
      });
    });

    this.userEvents.emitUpdated(await this.findOne(id));
  }

  // Avatar cũ lưu base64 trong database; chuyển sang tệp một lần lúc khởi động.
  private async moveBase64AvatarsToFiles() {
    const users = await this.userRepository.find({
      where: { avatar: Like('data:image/%') },
      select: { id: true, avatar: true },
    });

    for (const user of users) {
      const url = await saveBase64Image(user.avatar ?? '');
      // Định dạng lạ thì giữ nguyên để không làm mất ảnh.
      if (url) {
        await this.userRepository.update(user.id, { avatar: url });
      }
    }
  }
}
