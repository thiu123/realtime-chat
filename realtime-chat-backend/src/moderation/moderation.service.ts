import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { MoreThan, QueryFailedError, Repository } from 'typeorm';

import { ConversationsService } from '../conversations/conversations.service';
import { MessagesService } from '../messages/messages.service';
import { User } from '../users/entities/user.entity';
import { CreateReportDto } from './dto/create-report.dto';
import { UserBlock } from './entities/user-block.entity';
import { UserReport } from './entities/user-report.entity';

const MAX_REPORTS_PER_HOUR = 10;
const ONE_HOUR_MS = 60 * 60 * 1000;

@Injectable()
export class ModerationService {
  constructor(
    @InjectRepository(UserBlock)
    private readonly blockRepository: Repository<UserBlock>,
    @InjectRepository(UserReport)
    private readonly reportRepository: Repository<UserReport>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly messagesService: MessagesService,
    private readonly conversationsService: ConversationsService,
  ) {}

  async listBlockedUsers(userId: string) {
    const blocks = await this.blockRepository.find({
      where: { blockerId: userId },
      relations: { blocked: true },
      order: { createdAt: 'DESC' },
    });

    return blocks.flatMap((block) => (block.blocked ? [block.blocked] : []));
  }

  async block(blockerId: string, blockedId: string) {
    if (blockerId === blockedId) {
      throw new BadRequestException('Không thể tự chặn chính mình');
    }
    await this.assertUserExists(blockedId);

    try {
      await this.blockRepository.save(
        this.blockRepository.create({ blockerId, blockedId }),
      );
    } catch (error) {
      const isDuplicate =
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === 'ER_DUP_ENTRY';
      if (!isDuplicate) throw error;
    }

    return { userId: blockedId, blocked: true };
  }

  async unblock(blockerId: string, blockedId: string) {
    if (isUUID(blockedId)) {
      await this.blockRepository.delete({ blockerId, blockedId });
    }

    return { userId: blockedId, blocked: false };
  }

  async isBlockedBetween(userA: string, userB: string) {
    if (!isUUID(userA) || !isUUID(userB)) {
      return false;
    }

    const count = await this.blockRepository.count({
      where: [
        { blockerId: userA, blockedId: userB },
        { blockerId: userB, blockedId: userA },
      ],
    });

    return count > 0;
  }

  async report(reporterId: string, dto: CreateReportDto) {
    if (reporterId === dto.userId) {
      throw new BadRequestException('Không thể tự báo cáo chính mình');
    }
    await this.assertUserExists(dto.userId);

    // Tin phải của người bị báo cáo và người báo cáo phải thuộc cuộc trò chuyện, tránh gắn id tin bất kỳ.
    if (dto.messageId) {
      const message = await this.messagesService.findOne(dto.messageId);
      await this.conversationsService.findOneForUser(
        message.conversationId,
        reporterId,
      );
      if (message.senderId !== dto.userId) {
        throw new BadRequestException(
          'Tin nhắn này không phải của người bị báo cáo',
        );
      }
    }

    const recentReports = await this.reportRepository.count({
      where: {
        reporterId,
        createdAt: MoreThan(new Date(Date.now() - ONE_HOUR_MS)),
      },
    });
    if (recentReports >= MAX_REPORTS_PER_HOUR) {
      throw new HttpException(
        'Bạn gửi báo cáo quá nhiều, vui lòng thử lại sau',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    await this.reportRepository.save(
      this.reportRepository.create({
        reporterId,
        reportedUserId: dto.userId,
        messageId: dto.messageId ?? null,
        reason: dto.reason,
        details: dto.details?.trim() || null,
      }),
    );

    return { message: 'Đã gửi báo cáo' };
  }

  private async assertUserExists(userId: string) {
    const exists = isUUID(userId)
      ? await this.userRepository.exists({ where: { id: userId } })
      : false;
    if (!exists) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }
  }
}
