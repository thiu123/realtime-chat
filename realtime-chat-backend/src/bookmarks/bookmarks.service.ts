import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { QueryFailedError, Repository } from 'typeorm';

import { ConversationsService } from '../conversations/conversations.service';
import { MessagesService } from '../messages/messages.service';
import { MessageBookmark } from './entities/message-bookmark.entity';

/**
 * Cột của tin nhắn được lấy ra trong danh sách đã lưu. Cố ý bỏ `imageUrl`: tin ảnh cũ
 * lưu cả ảnh base64 trong đó, danh sách này không cần và rất nặng.
 */
const BOOKMARKED_MESSAGE_FIELDS = {
  id: true,
  conversationId: true,
  senderId: true,
  type: true,
  content: true,
  fileUrl: true,
  fileName: true,
  fileSize: true,
  pinnedAt: true,
  createdAt: true,
  sender: { id: true, name: true },
} as const;

@Injectable()
export class BookmarksService {
  constructor(
    @InjectRepository(MessageBookmark)
    private readonly bookmarkRepository: Repository<MessageBookmark>,
    private readonly messagesService: MessagesService,
    private readonly conversationsService: ConversationsService,
  ) {}

  /** Các tin mình đã lưu, lưu gần nhất lên đầu. */
  async list(userId: string) {
    const rows = await this.bookmarkRepository.find({
      where: { userId },
      relations: { message: { sender: true } },
      select: {
        messageId: true,
        createdAt: true,
        message: BOOKMARKED_MESSAGE_FIELDS,
      },
      order: { createdAt: 'DESC' },
    });

    return {
      bookmarks: rows.map((row) => ({
        messageId: row.messageId,
        createdAt: row.createdAt,
        message: row.message,
      })),
    };
  }

  /**
   * Lưu một tin. Chỉ thành viên của cuộc trò chuyện chứa tin đó mới lưu được; người ngoài
   * nhận 404 giống như tin không tồn tại. Lưu tin đã lưu rồi thì không đổi gì.
   */
  async add(userId: string, messageId: string) {
    const message = await this.messagesService.findOne(messageId);
    await this.conversationsService.findOneForUser(
      message.conversationId,
      userId,
    );

    try {
      await this.bookmarkRepository.save(
        this.bookmarkRepository.create({ messageId: message.id, userId }),
      );
    } catch (error) {
      // Bấm hai lần thật nhanh: lần hai gặp khoá chính trùng, kết quả mong muốn đã đạt.
      const isDuplicate =
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === 'ER_DUP_ENTRY';
      if (!isDuplicate) throw error;
    }

    const saved = await this.bookmarkRepository.findOneOrFail({
      where: { messageId: message.id, userId },
    });

    return { messageId: saved.messageId, createdAt: saved.createdAt };
  }

  /** Bỏ lưu. Tin chưa lưu thì không đổi gì. */
  async remove(userId: string, messageId: string) {
    if (isUUID(messageId)) {
      await this.bookmarkRepository.delete({ messageId, userId });
    }

    return { messageId };
  }
}
