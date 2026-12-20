import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { In, Not, Repository } from 'typeorm';

import { Message } from '../messages/entities/message.entity';
import { User } from '../users/entities/user.entity';
import { Conversation } from './entities/conversation.entity';

/**
 * Khi trả cuộc trò chuyện về cho client, nạp kèm:
 * - participants: những người tham gia (để có tên + avatar)
 * - lastMessage: tin nhắn cuối, cùng danh sách người đã đọc nó
 */
const WITH_PARTICIPANTS_AND_LAST_MESSAGE = {
  participants: true,
  lastMessage: { reads: true },
} as const;

/**
 * Lưu ý về isUUID: id đến từ WebSocket không được ValidationPipe kiểm tra.
 * Nếu id là undefined, TypeORM sẽ bỏ qua điều kiện `where` và trả về dòng đầu
 * tiên của bảng, nên ta kiểm tra id trước khi truy vấn.
 */
@Injectable()
export class ConversationsService {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
    // Cần repository Message để đếm số tin nhắn chưa đọc.
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /**
   * Lấy cuộc trò chuyện giữa 2 người; chưa có thì tạo mới.
   * Nhờ vậy client chỉ cần gọi 1 API duy nhất khi bấm vào một người bạn.
   */
  async createOrGet(userId: string, participantId: string) {
    if (userId === participantId) {
      throw new BadRequestException('Không thể tự trò chuyện với chính mình');
    }

    const existing = await this.findBetweenUsers(userId, participantId);
    if (existing) {
      return existing;
    }

    // Cả 2 người phải có thật trong bảng users (bảng conversation_participants
    // có khoá ngoại trỏ tới users).
    const users = await this.userRepository.find({
      where: { id: In([userId, participantId]) },
    });
    if (users.length !== 2) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const conversation = await this.conversationRepository.save(
      this.conversationRepository.create({ participants: users }),
    );

    // Nạp lại để client nhận luôn tên + avatar của 2 người tham gia.
    return this.findOne(conversation.id);
  }

  /**
   * Danh sách cuộc trò chuyện của một user, kèm số tin nhắn chưa đọc.
   * Sắp xếp theo tin nhắn mới nhất giống các app chat thông thường.
   */
  async findAllByUserId(userId: string) {
    const conversations = await this.findConversationsOfUser(userId);
    if (conversations.length === 0) {
      return [];
    }

    // Lấy các tin do NGƯỜI KHÁC gửi trong những cuộc trò chuyện này,
    // kèm danh sách người đã đọc.
    const messagesFromOthers = await this.messageRepository.find({
      where: {
        conversationId: In(conversations.map((c) => c.id)),
        senderId: Not(userId),
      },
      relations: { reads: true },
    });

    // Tin chưa đọc = tin của người khác mà mình chưa có trong danh sách đã đọc.
    for (const conversation of conversations) {
      conversation.unreadCount = messagesFromOthers.filter(
        (message) =>
          message.conversationId === conversation.id &&
          !message.isReadBy(userId),
      ).length;
    }

    return conversations;
  }

  /**
   * Chỉ id các cuộc trò chuyện của một user (nhẹ hơn findAllByUserId vì không nạp người
   * tham gia hay đếm chưa đọc). Dùng để giới hạn phạm vi tìm kiếm tin nhắn.
   */
  async findIdsByUserId(userId: string) {
    if (!isUUID(userId)) {
      return [];
    }

    const mine = await this.conversationRepository.find({
      where: { participants: { id: userId } },
      select: { id: true },
    });

    return mine.map((conversation) => conversation.id);
  }

  /** Tìm cuộc trò chuyện chứa đúng 2 người này, không có thì trả về null. */
  private async findBetweenUsers(userId: string, participantId: string) {
    const conversations = await this.findConversationsOfUser(userId);

    return (
      conversations.find((conversation) =>
        conversation.participants.some((p) => p.id === participantId),
      ) ?? null
    );
  }

  /** Tìm theo id, trả về null nếu không có (dùng cho luồng nội bộ như ChatGateway). */
  async findById(conversationId: string) {
    if (!isUUID(conversationId)) {
      return null;
    }

    return this.conversationRepository.findOne({
      where: { id: conversationId },
      relations: WITH_PARTICIPANTS_AND_LAST_MESSAGE,
    });
  }

  /**
   * Lấy cuộc trò chuyện nếu `userId` thật sự là thành viên của nó.
   * Trả về null nếu không tồn tại HOẶC không phải thành viên - gộp hai trường hợp
   * làm một để người ngoài không dò được id nào có tồn tại.
   */
  async findByIdForUser(conversationId: string, userId: string) {
    const conversation = await this.findById(conversationId);
    const isParticipant = conversation?.participants.some(
      (participant) => participant.id === userId,
    );

    return conversation && isParticipant ? conversation : null;
  }

  /**
   * Bản REST của findByIdForUser: ném 404 thay vì trả null.
   * Người ngoài cũng nhận 404 (không phải 403) để không đoán được id nào có thật.
   */
  async findOneForUser(conversationId: string, userId: string) {
    const conversation = await this.findByIdForUser(conversationId, userId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    return conversation;
  }

  /** Giống findById nhưng ném lỗi 404 nếu không tìm thấy (dùng nội bộ, KHÔNG kiểm tra quyền). */
  async findOne(conversationId: string) {
    const conversation = await this.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    return conversation;
  }

  /** Gọi mỗi khi có tin nhắn mới để danh sách chat luôn hiển thị đúng thứ tự. */
  updateLastMessage(conversationId: string, messageId: string) {
    return this.conversationRepository.update(conversationId, {
      lastMessageId: messageId,
      lastMessageAt: new Date(),
    });
  }

  /** Xoá cuộc trò chuyện. Chỉ thành viên của nó mới được xoá. */
  async remove(conversationId: string, userId: string) {
    // Bước 1: kiểm tra quyền (ném 404 nếu không có hoặc không phải thành viên).
    await this.findOneForUser(conversationId, userId);

    // Bước 2: xoá. Tin nhắn, lượt đọc, reaction bị xoá theo nhờ ON DELETE CASCADE.
    await this.conversationRepository.delete(conversationId);

    return { message: 'Đã xoá cuộc trò chuyện' };
  }

  /**
   * Các cuộc trò chuyện mà user này tham gia, mới nhất lên đầu.
   *
   * Làm 2 bước vì nếu vừa lọc vừa nạp `participants` trong một truy vấn thì
   * chỉ còn lại chính user đó, mất người kia:
   *   1. Tìm id các cuộc trò chuyện có user tham gia.
   *   2. Nạp đầy đủ các cuộc trò chuyện đó (cả 2 người tham gia).
   */
  private async findConversationsOfUser(userId: string) {
    if (!isUUID(userId)) {
      return [];
    }

    const mine = await this.conversationRepository.find({
      where: { participants: { id: userId } },
      select: { id: true },
    });
    if (mine.length === 0) {
      return [];
    }

    return this.conversationRepository.find({
      where: { id: In(mine.map((conversation) => conversation.id)) },
      relations: WITH_PARTICIPANTS_AND_LAST_MESSAGE,
      order: { lastMessageAt: 'DESC', createdAt: 'DESC' },
    });
  }
}
