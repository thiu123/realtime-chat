import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Not, Repository } from 'typeorm';

import { CreateMessageDto } from './dto/create-message.dto';
import { MessageRead } from './entities/message-read.entity';
import { Message, MessageType } from './entities/message.entity';

/**
 * Khi trả tin nhắn về cho client, nạp kèm:
 * - sender: người gửi (để có tên + avatar)
 * - reads: danh sách người đã đọc
 */
const WITH_SENDER_AND_READS = { sender: true, reads: true } as const;

/**
 * Lưu ý về isUUID: dữ liệu từ REST đã được ValidationPipe kiểm tra, nhưng dữ liệu
 * từ WebSocket thì KHÔNG. Nếu id là undefined, TypeORM sẽ bỏ qua điều kiện
 * `where` và trả về dòng đầu tiên của bảng, nên ta kiểm tra id trước khi truy vấn.
 */
@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    @InjectRepository(MessageRead)
    private readonly readRepository: Repository<MessageRead>,
  ) {}

  /** Tạo tin nhắn mới. */
  async create(senderId: string, createMessageDto: CreateMessageDto) {
    // Bước 1: lưu tin nhắn.
    const message = await this.messageRepository.save(
      this.messageRepository.create({
        conversationId: createMessageDto.conversationId,
        senderId,
        type: createMessageDto.type ?? MessageType.TEXT,
        content: createMessageDto.content ?? '',
        imageUrl: createMessageDto.imageUrl ?? null,
      }),
    );

    // Bước 2: người gửi coi như đã đọc tin của chính mình.
    await this.readRepository.save(
      this.readRepository.create({ messageId: message.id, userId: senderId }),
    );

    // Bước 3: nạp lại để client nhận được luôn tên + avatar người gửi.
    return this.findOne(message.id);
  }

  /** Toàn bộ tin nhắn của một cuộc trò chuyện, sắp xếp từ cũ đến mới. */
  findByConversation(conversationId: string) {
    if (!isUUID(conversationId)) {
      return [];
    }

    return this.messageRepository.find({
      where: { conversationId },
      relations: WITH_SENDER_AND_READS,
      order: { createdAt: 'ASC' },
    });
  }

  /** Lấy một tin nhắn, ném lỗi 404 nếu không tồn tại. */
  async findOne(messageId: string) {
    const message = isUUID(messageId)
      ? await this.messageRepository.findOne({
          where: { id: messageId },
          relations: WITH_SENDER_AND_READS,
        })
      : null;

    if (!message) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    return message;
  }

  /** Sửa nội dung tin nhắn. Chỉ người gửi mới có quyền sửa. */
  async update(messageId: string, senderId: string, content: string) {
    await this.assertOwnedMessage(messageId, senderId);
    await this.messageRepository.update(messageId, { content });

    return this.findOne(messageId);
  }

  /** Xoá tin nhắn. Chỉ người gửi mới có quyền xoá. */
  async remove(messageId: string, senderId: string) {
    // Lấy conversationId TRƯỚC khi xoá, để ChatGateway biết phải báo vào phòng nào.
    const { conversationId } = await this.assertOwnedMessage(
      messageId,
      senderId,
    );

    await this.messageRepository.delete(messageId);

    return { message: 'Đã xoá tin nhắn', messageId, conversationId };
  }

  /**
   * Đánh dấu đã đọc toàn bộ tin nhắn chưa đọc trong một cuộc trò chuyện.
   * Trả về danh sách id vừa được đánh dấu để ChatGateway báo cho người gửi biết.
   */
  async markConversationAsRead(conversationId: string, userId: string) {
    if (!isUUID(conversationId)) {
      return { messageIds: [] as string[] };
    }

    // Bước 1: lấy các tin do NGƯỜI KHÁC gửi, kèm danh sách người đã đọc.
    const messagesFromOthers = await this.messageRepository.find({
      where: { conversationId, senderId: Not(userId) },
      relations: { reads: true },
    });

    // Bước 2: giữ lại những tin mình chưa đọc.
    const unreadMessages = messagesFromOthers.filter(
      (message) => !message.isReadBy(userId),
    );

    // Bước 3: thêm một dòng "mình đã đọc" cho mỗi tin đó.
    await this.readRepository.save(
      unreadMessages.map((message) =>
        this.readRepository.create({ messageId: message.id, userId }),
      ),
    );

    return { messageIds: unreadMessages.map((message) => message.id) };
  }

  /**
   * Kiểm tra tin nhắn tồn tại và thuộc về `senderId`.
   * Tách 2 loại lỗi cho rõ ràng: 404 (không có tin) và 403 (tin của người khác).
   */
  private async assertOwnedMessage(messageId: string, senderId: string) {
    const message = isUUID(messageId)
      ? await this.messageRepository.findOne({ where: { id: messageId } })
      : null;

    if (!message) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    if (message.senderId !== senderId) {
      throw new ForbiddenException(
        'Bạn chỉ thao tác được với tin nhắn của mình',
      );
    }

    return message;
  }
}
