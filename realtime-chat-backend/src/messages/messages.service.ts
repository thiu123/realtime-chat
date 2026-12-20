import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import {
  FindOptionsWhere,
  In,
  IsNull,
  LessThan,
  Like,
  MoreThan,
  Not,
  QueryFailedError,
  Repository,
} from 'typeorm';

import { CreateMessageDto } from './dto/create-message.dto';
import {
  DEFAULT_MESSAGE_PAGE_SIZE,
  FindMessagesQueryDto,
} from './dto/find-messages-query.dto';
import { MessageReaction } from './entities/message-reaction.entity';
import { MessageRead } from './entities/message-read.entity';
import { Message, MessageType } from './entities/message.entity';
import { isValidReactionEmoji } from './reaction-emoji';
import { MAX_UPLOAD_BYTES, isUploadUrl } from '../uploads/uploads.constants';

/**
 * Khi trả tin nhắn về cho client, nạp kèm:
 * - sender: người gửi (để có tên + avatar)
 * - reads: danh sách người đã đọc
 * - reactions: các emoji đã được thả vào tin nhắn
 */
const WITH_SENDER_READS_AND_REACTIONS = {
  sender: true,
  reads: true,
  reactions: true,
} as const;

/** Một cuộc trò chuyện ghim tối đa bấy nhiêu tin, để danh sách ghim luôn gọn. */
const MAX_PINNED_PER_CONVERSATION = 50;

/** Trần cho số kết quả tìm kiếm (khớp với @Max của SearchMessagesQueryDto). */
const MAX_SEARCH_RESULTS = 50;

/** Tên tệp đính kèm dài tối đa bằng độ dài cột `file_name`. */
const MAX_FILE_NAME_LENGTH = 255;

/**
 * Cột nào của tin nhắn được lấy ra khi tìm kiếm. Cố ý bỏ `imageUrl`: tin ảnh cũ lưu cả
 * ảnh base64 trong đó, kết quả tìm kiếm không cần và rất nặng.
 */
const SEARCH_RESULT_FIELDS = {
  id: true,
  conversationId: true,
  senderId: true,
  type: true,
  content: true,
  fileName: true,
  createdAt: true,
  sender: { id: true, name: true },
} as const;

/** Một tin nhắn có tối đa bấy nhiêu LOẠI emoji khác nhau, để không ai thả hàng trăm emoji làm tràn tin. */
const MAX_REACTION_KINDS_PER_MESSAGE = 20;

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
    @InjectRepository(MessageReaction)
    private readonly reactionRepository: Repository<MessageReaction>,
  ) {}

  /** Tạo tin nhắn mới. */
  async create(senderId: string, createMessageDto: CreateMessageDto) {
    // Dữ liệu từ WebSocket không qua ValidationPipe nên kiểm tra kỹ ở đây.
    const attachment = this.validateContent(createMessageDto);

    // Bước 1: lưu tin nhắn.
    const message = await this.messageRepository.save(
      this.messageRepository.create({
        conversationId: createMessageDto.conversationId,
        senderId,
        ...attachment,
      }),
    );

    // Bước 2: người gửi coi như đã đọc tin của chính mình.
    await this.readRepository.save(
      this.readRepository.create({ messageId: message.id, userId: senderId }),
    );

    // Bước 3: nạp lại để client nhận được luôn tên + avatar người gửi.
    return this.findOne(message.id);
  }

  /**
   * Kiểm tra nội dung tin nhắn theo từng loại và trả về đúng những cột cần lưu
   * (ví dụ tin chữ thì không được mang theo `fileUrl` mà client lỡ gửi kèm).
   */
  private validateContent(dto: CreateMessageDto) {
    const type = dto.type ?? MessageType.TEXT;
    if (!Object.values(MessageType).includes(type)) {
      throw new BadRequestException('Loại tin nhắn không hợp lệ');
    }

    const content = dto.content ?? '';
    if (typeof content !== 'string') {
      throw new BadRequestException('Nội dung tin nhắn không hợp lệ');
    }

    const empty = {
      imageUrl: null,
      fileUrl: null,
      fileName: null,
      fileSize: null,
    };

    if (type === MessageType.IMAGE) {
      // Chỉ nhận ảnh đã upload (UploadsController). Không nhận base64 nữa vì nhét ảnh
      // vào database làm bảng messages phình rất nhanh.
      if (!isUploadUrl(dto.imageUrl)) {
        throw new BadRequestException('Ảnh phải được tải lên trước khi gửi');
      }

      return { type, content, ...empty, imageUrl: dto.imageUrl };
    }

    if (type === MessageType.FILE) {
      const { fileUrl, fileName, fileSize } = dto;
      if (!isUploadUrl(fileUrl)) {
        throw new BadRequestException('Tệp phải được tải lên trước khi gửi');
      }
      if (
        typeof fileName !== 'string' ||
        fileName.trim().length === 0 ||
        fileName.length > MAX_FILE_NAME_LENGTH
      ) {
        throw new BadRequestException('Tên tệp không hợp lệ');
      }
      if (
        !Number.isInteger(fileSize) ||
        (fileSize as number) < 0 ||
        (fileSize as number) > MAX_UPLOAD_BYTES
      ) {
        throw new BadRequestException('Dung lượng tệp không hợp lệ');
      }

      return {
        type,
        content,
        ...empty,
        fileUrl,
        fileName: fileName.trim(),
        fileSize: fileSize as number,
      };
    }

    // Tin chữ / emoji bắt buộc có nội dung.
    if (content.trim().length === 0) {
      throw new BadRequestException('Tin nhắn không được để trống');
    }

    return { type, content, ...empty };
  }

  /**
   * Một "trang" tin nhắn của cuộc trò chuyện, kiểu cuộn vô hạn của Slack.
   *
   * - Không có `before`: trả `limit` tin MỚI NHẤT.
   * - Có `before` (id của tin cũ nhất client đang có): trả `limit` tin ngay phía trước nó.
   *
   * Kết quả luôn xếp từ cũ đến mới để client ghép thẳng vào đầu danh sách.
   * `hasMore` cho biết phía trước còn tin cũ hơn nữa hay không.
   */
  async findByConversation(
    conversationId: string,
    { before, limit = DEFAULT_MESSAGE_PAGE_SIZE }: FindMessagesQueryDto = {},
  ) {
    if (!isUUID(conversationId)) {
      return { messages: [] as Message[], hasMore: false };
    }

    // Điều kiện "cũ hơn tin `before`". Mặc định là mọi tin của cuộc trò chuyện.
    let where: FindOptionsWhere<Message> | FindOptionsWhere<Message>[] = {
      conversationId,
    };

    if (before) {
      const cursor = await this.messageRepository.findOne({
        where: { id: before, conversationId },
      });

      // Tin mốc đã bị xoá (hoặc không thuộc cuộc trò chuyện này) thì không có chỗ để tính tiếp.
      if (!cursor) {
        throw new NotFoundException('Không tìm thấy tin nhắn mốc');
      }

      // Hai tin có thể trùng đúng từng mili-giây, nên khi bằng nhau thì so tiếp theo id.
      // Mảng trong `where` nghĩa là OR: (createdAt < mốc) HOẶC (createdAt = mốc VÀ id < id mốc).
      where = [
        { conversationId, createdAt: LessThan(cursor.createdAt) },
        {
          conversationId,
          createdAt: cursor.createdAt,
          id: LessThan(cursor.id),
        },
      ];
    }

    // Lấy dư 1 tin: nếu có đủ limit + 1 tin thì chắc chắn còn tin cũ hơn, khỏi cần đếm riêng.
    // Phải xếp MỚI -> CŨ ở đây thì `take` mới cắt đúng các tin gần mốc nhất.
    const rows = await this.messageRepository.find({
      where,
      relations: WITH_SENDER_READS_AND_REACTIONS,
      order: { createdAt: 'DESC', id: 'DESC' },
      take: limit + 1,
    });

    const hasMore = rows.length > limit;

    // Bỏ tin dư, rồi đảo lại thành cũ -> mới.
    const messages = rows.slice(0, limit).reverse();

    return { messages, hasMore };
  }

  /** Lấy một tin nhắn, ném lỗi 404 nếu không tồn tại. */
  async findOne(messageId: string) {
    const message = isUUID(messageId)
      ? await this.messageRepository.findOne({
          where: { id: messageId },
          relations: WITH_SENDER_READS_AND_REACTIONS,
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
   * Tìm tin nhắn có chứa `keyword` (hoặc tên tệp đính kèm chứa nó), mới nhất lên đầu.
   *
   * `conversationIds` là các cuộc trò chuyện mà người tìm là thành viên - do controller
   * lấy từ token, nên không ai tìm được tin ở cuộc trò chuyện của người khác.
   *
   * Dùng LIKE '%từ khoá%' nên MySQL phải quét các tin của những cuộc trò chuyện đó (không
   * dùng được index). Ổn khi dữ liệu còn nhỏ; về sau nên chuyển sang FULLTEXT index.
   * Collation `utf8mb4_unicode_ci` khiến việc tìm không phân biệt hoa/thường và dấu.
   */
  async search(conversationIds: string[], keyword: string, limit = 20) {
    const text = keyword.trim();
    if (conversationIds.length === 0 || text.length === 0) {
      return [];
    }

    // `%` và `_` là ký tự đặc biệt của LIKE; người dùng gõ "50%" thì phải hiểu là chữ "50%".
    const pattern = `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    const inConversations = In(conversationIds);

    return this.messageRepository.find({
      // Mảng trong `where` nghĩa là OR: khớp nội dung HOẶC khớp tên tệp.
      where: [
        { conversationId: inConversations, content: Like(pattern) },
        { conversationId: inConversations, fileName: Like(pattern) },
      ],
      select: SEARCH_RESULT_FIELDS,
      relations: { sender: true },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: Math.min(limit, MAX_SEARCH_RESULTS),
    });
  }

  /** Các tin đang được ghim trong một cuộc trò chuyện, ghim mới nhất lên đầu. */
  findPinned(conversationId: string) {
    if (!isUUID(conversationId)) {
      return Promise.resolve([] as Message[]);
    }

    return this.messageRepository.find({
      where: { conversationId, pinnedAt: Not(IsNull()) },
      relations: WITH_SENDER_READS_AND_REACTIONS,
      order: { pinnedAt: 'DESC', id: 'DESC' },
    });
  }

  /**
   * Ghim hoặc bỏ ghim một tin. Ghim tin đã ghim (hay bỏ ghim tin chưa ghim) thì không
   * đổi gì, để bấm hai lần liền nhau cũng không sinh lỗi.
   *
   * Việc người này có thuộc cuộc trò chuyện của tin hay không do ChatGateway kiểm tra.
   */
  async setPinned(messageId: string, userId: string, pinned: boolean) {
    const message = await this.findOne(messageId);

    if (pinned && !message.pinnedAt) {
      const pinnedCount = await this.messageRepository.count({
        where: {
          conversationId: message.conversationId,
          pinnedAt: Not(IsNull()),
        },
      });
      if (pinnedCount >= MAX_PINNED_PER_CONVERSATION) {
        throw new BadRequestException(
          `Mỗi cuộc trò chuyện chỉ ghim được tối đa ${MAX_PINNED_PER_CONVERSATION} tin`,
        );
      }

      await this.messageRepository.update(messageId, {
        pinnedAt: new Date(),
        pinnedById: userId,
      });
    } else if (!pinned && message.pinnedAt) {
      await this.messageRepository.update(messageId, {
        pinnedAt: null,
        pinnedById: null,
      });
    }

    return this.findOne(messageId);
  }

  /**
   * Thả emoji vào tin nhắn; nếu người này đã thả đúng emoji đó rồi thì gỡ ra (bấm lần hai = bỏ).
   * Trả về danh sách reaction MỚI NHẤT của tin nhắn, để ChatGateway gửi nguyên cho mọi người.
   * Gửi cả danh sách thay vì "vừa thêm/xoá cái gì" thì client có lỡ nhận thiếu một sự kiện
   * cũng không bị lệch.
   *
   * Việc kiểm tra người này có thuộc cuộc trò chuyện của tin nhắn hay không do ChatGateway làm.
   */
  async toggleReaction(messageId: string, userId: string, emoji: string) {
    // Payload WebSocket không qua ValidationPipe nên phải tự kiểm tra ở đây.
    if (!isValidReactionEmoji(emoji)) {
      throw new BadRequestException('Emoji không hợp lệ');
    }

    const current = await this.reactionRepository.find({
      where: { messageId },
    });
    const alreadyReacted = current.some(
      (reaction) => reaction.userId === userId && reaction.emoji === emoji,
    );

    if (alreadyReacted) {
      await this.reactionRepository.delete({ messageId, userId, emoji });
    } else {
      const kinds = new Set(current.map((reaction) => reaction.emoji));
      if (!kinds.has(emoji) && kinds.size >= MAX_REACTION_KINDS_PER_MESSAGE) {
        throw new BadRequestException(
          `Một tin nhắn chỉ có tối đa ${MAX_REACTION_KINDS_PER_MESSAGE} loại emoji`,
        );
      }

      try {
        await this.reactionRepository.save(
          this.reactionRepository.create({ messageId, userId, emoji }),
        );
      } catch (error) {
        // Bấm hai lần thật nhanh: lần hai gặp khoá chính trùng vì lần một vừa lưu xong.
        // Kết quả mong muốn (đã có reaction) đã đạt, nên không coi là lỗi.
        const isDuplicate =
          error instanceof QueryFailedError &&
          (error.driverError as { code?: string }).code === 'ER_DUP_ENTRY';
        if (!isDuplicate) throw error;
      }
    }

    return this.reactionRepository.find({
      where: { messageId },
      order: { createdAt: 'ASC' },
    });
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
   * Đánh dấu "chưa đọc" từ một tin trở đi: xoá lượt đọc của `userId` ở tin đó và mọi tin
   * của người khác mới hơn nó trong cùng cuộc trò chuyện. Trả về id các tin vừa chuyển
   * về chưa đọc để ChatGateway báo cho các tab và cho người gửi (dấu "Seen" quay về "Sent").
   *
   * Việc người này có thuộc cuộc trò chuyện hay không do ChatGateway kiểm tra.
   */
  async markAsUnreadFrom(messageId: string, userId: string) {
    const target = await this.findOne(messageId);

    // Tin của chính mình thì không có khái niệm chưa đọc (lúc gửi đã tự tính là đã đọc).
    if (target.senderId === userId) {
      throw new BadRequestException(
        'Chỉ đánh dấu chưa đọc được tin của người khác',
      );
    }

    // Hai tin có thể trùng đúng từng mili-giây, nên khi bằng nhau thì so tiếp theo id
    // (giống cách phân trang ở findByConversation). Mảng trong `where` nghĩa là OR.
    const newerOrSame = await this.messageRepository.find({
      where: [
        {
          conversationId: target.conversationId,
          senderId: Not(userId),
          createdAt: MoreThan(target.createdAt),
        },
        {
          conversationId: target.conversationId,
          senderId: Not(userId),
          createdAt: target.createdAt,
          id: Not(LessThan(target.id)),
        },
      ],
      relations: { reads: true },
      select: { id: true, reads: { messageId: true, userId: true } },
    });

    // Chỉ những tin mình đã đọc mới có gì để xoá.
    const messageIds = newerOrSame
      .filter((message) => message.isReadBy(userId))
      .map((message) => message.id);

    if (messageIds.length > 0) {
      await this.readRepository.delete({
        userId,
        messageId: In(messageIds),
      });
    }

    return { conversationId: target.conversationId, messageIds };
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
