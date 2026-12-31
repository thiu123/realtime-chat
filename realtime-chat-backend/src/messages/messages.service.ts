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

import {
  Conversation,
  ConversationType,
} from '../conversations/entities/conversation.entity';
import { CreateMessageDto } from './dto/create-message.dto';
import {
  DEFAULT_MESSAGE_PAGE_SIZE,
  FindMessagesQueryDto,
} from './dto/find-messages-query.dto';
import { MessageMention } from './entities/message-mention.entity';
import { MessageReaction } from './entities/message-reaction.entity';
import { MessageRead } from './entities/message-read.entity';
import { Message, MessageType, ThreadSummary } from './entities/message.entity';
import { findMentionedUserIds } from './mentions';
import { isValidReactionEmoji } from './reaction-emoji';
import { MAX_UPLOAD_BYTES, isUploadUrl } from '../uploads/uploads.constants';

const WITH_SENDER_READS_AND_REACTIONS = {
  sender: true,
  reads: true,
  reactions: true,
  mentions: true,
} as const;

const MAX_PINNED_PER_CONVERSATION = 50;

const MAX_SEARCH_RESULTS = 50;

const THREADS_PAGE_SIZE = 50;

const MAX_FILE_NAME_LENGTH = 255;

// Cố ý bỏ imageUrl: tin ảnh cũ lưu cả base64, kết quả tìm kiếm không cần và rất nặng.
const SEARCH_RESULT_FIELDS = {
  id: true,
  conversationId: true,
  senderId: true,
  threadId: true,
  type: true,
  content: true,
  fileName: true,
  createdAt: true,
  sender: { id: true, name: true },
} as const;

const MAX_REACTION_KINDS_PER_MESSAGE = 20;

// Tin được trích dẫn chỉ cần vài field, không kéo imageUrl (tin cũ lưu base64 rất nặng).
const REPLY_PREVIEW_FIELDS = {
  id: true,
  conversationId: true,
  senderId: true,
  type: true,
  content: true,
  fileName: true,
  sender: { id: true, name: true },
} as const;

const MAX_REPLY_PREVIEW_LENGTH = 200;

// id từ WebSocket không qua ValidationPipe: id undefined làm TypeORM bỏ điều kiện where và trả dòng đầu tiên của bảng, nên phải kiểm tra isUUID.
@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    @InjectRepository(MessageRead)
    private readonly readRepository: Repository<MessageRead>,
    @InjectRepository(MessageReaction)
    private readonly reactionRepository: Repository<MessageReaction>,
    @InjectRepository(MessageMention)
    private readonly mentionRepository: Repository<MessageMention>,
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
  ) {}

  async create(senderId: string, createMessageDto: CreateMessageDto) {
    const attachment = this.validateContent(createMessageDto);
    const replyToId = await this.validateReplyTarget(
      createMessageDto.conversationId,
      createMessageDto.replyToId,
    );
    const threadId = await this.validateThread(
      createMessageDto.conversationId,
      createMessageDto.threadId,
    );

    const message = await this.messageRepository.save(
      this.messageRepository.create({
        conversationId: createMessageDto.conversationId,
        senderId,
        replyToId,
        threadId,
        ...attachment,
      }),
    );

    await this.readRepository.save(
      this.readRepository.create({ messageId: message.id, userId: senderId }),
    );
    await this.saveMentions(message);

    const saved = await this.findOne(message.id);
    if (threadId) await this.attachThreads([saved]);

    return saved;
  }

  // Thread chỉ có một cấp: tin gốc phải nằm ở khung chat chính của cùng cuộc trò chuyện.
  private async validateThread(
    conversationId: string,
    threadId?: string | null,
  ) {
    if (threadId === undefined || threadId === null) return null;

    const root = isUUID(threadId)
      ? await this.messageRepository.findOne({
          where: { id: threadId, conversationId, threadId: IsNull() },
          select: { id: true },
        })
      : null;

    if (!root) {
      throw new BadRequestException('Tin gốc của thread không tồn tại');
    }

    return root.id;
  }

  // Tin trả lời cũng được gắn tóm tắt của thread chứa nó, để client cập nhật số trả lời ở tin gốc.
  private async attachThreads(messages: Message[]) {
    if (messages.length === 0) return messages;

    const summaries = await this.findThreadSummaries(
      messages.map((message) => message.threadId ?? message.id),
    );
    for (const message of messages) {
      message.thread = summaries.get(message.threadId ?? message.id) ?? null;
    }

    return messages;
  }

  private async findThreadSummaries(rootIds: string[]) {
    const inRoots = In(rootIds);
    const rows = await this.messageRepository.find({
      where: [{ id: inRoots }, { threadId: inRoots }],
      select: { id: true, threadId: true, senderId: true, createdAt: true },
      order: { createdAt: 'ASC', id: 'ASC' },
    });

    const summaries = new Map<string, ThreadSummary>();
    for (const rootId of new Set(rootIds)) {
      const replies = rows.filter((row) => row.threadId === rootId);
      if (replies.length === 0) continue;

      const members = rows.filter(
        (row) => row.id === rootId || row.threadId === rootId,
      );
      summaries.set(rootId, {
        replyCount: replies.length,
        lastReplyAt: replies[replies.length - 1].createdAt,
        userIds: [...new Set(members.map((row) => row.senderId))],
      });
    }

    return summaries;
  }

  // Trả về tin gốc đứng đầu, sau đó là mọi tin trả lời xếp cũ -> mới.
  async findThread(rootId: string) {
    const root = await this.findOne(rootId);
    if (root.threadId) {
      throw new BadRequestException('Tin này đã nằm trong một thread');
    }

    const replies = await this.messageRepository.find({
      where: { threadId: root.id },
      relations: WITH_SENDER_READS_AND_REACTIONS,
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    await this.attachReplyTo(replies);
    await this.attachThreads([root]);

    return [root, ...replies];
  }

  // Thread mà mình viết tin gốc hoặc đã trả lời, thread có trả lời mới nhất đứng đầu.
  async findJoinedThreads(
    conversationIds: string[],
    userId: string,
    before?: Date,
  ) {
    const empty = { threads: [], hasMore: false };
    if (conversationIds.length === 0) return empty;

    const inConversations = In(conversationIds);
    const replies = await this.messageRepository.find({
      where: [
        {
          conversationId: inConversations,
          threadId: Not(IsNull()),
          senderId: userId,
        },
        { conversationId: inConversations, threadRoot: { senderId: userId } },
      ],
      select: { id: true, threadId: true },
    });
    const rootIds = [
      ...new Set(
        replies
          .map((reply) => reply.threadId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (rootIds.length === 0) return empty;

    const summaries = await this.findThreadSummaries(rootIds);
    const remaining = [...summaries]
      .filter(([, { lastReplyAt }]) => !before || lastReplyAt < before)
      .sort(
        ([, a], [, b]) => b.lastReplyAt.getTime() - a.lastReplyAt.getTime(),
      );
    const page = remaining.slice(0, THREADS_PAGE_SIZE);

    const roots = await this.messageRepository.find({
      where: { id: In(page.map(([rootId]) => rootId)) },
      select: SEARCH_RESULT_FIELDS,
      relations: { sender: true },
    });
    const rootById = new Map(roots.map((root) => [root.id, root]));

    const threads = page.flatMap(([rootId, thread]) => {
      const root = rootById.get(rootId);
      return root ? [{ ...root, thread }] : [];
    });

    return { threads, hasMore: remaining.length > page.length };
  }

  // Tin gốc phải nằm cùng cuộc trò chuyện, không thì người ngoài đọc được tin của đoạn chat khác qua bản trích dẫn.
  private async validateReplyTarget(
    conversationId: string,
    replyToId?: string | null,
  ) {
    if (replyToId === undefined || replyToId === null) return null;

    const target = isUUID(replyToId)
      ? await this.messageRepository.findOne({
          where: { id: replyToId, conversationId },
          select: { id: true },
        })
      : null;

    if (!target) {
      throw new BadRequestException('Tin nhắn được trả lời không tồn tại');
    }

    return target.id;
  }

  private async saveMentions(
    message: Pick<Message, 'id' | 'conversationId' | 'senderId' | 'content'>,
  ) {
    if (!message.content?.includes('@')) return;

    const conversation = await this.conversationRepository.findOne({
      where: { id: message.conversationId },
      relations: { participants: true },
    });
    if (conversation?.type !== ConversationType.CHANNEL) return;

    const others = conversation.participants.filter(
      (member) => member.id !== message.senderId,
    );
    const userIds = findMentionedUserIds(message.content, others);

    await this.mentionRepository.save(
      userIds.map((userId) =>
        this.mentionRepository.create({ messageId: message.id, userId }),
      ),
    );
  }

  private async attachReplyTo(messages: Message[]) {
    const replyToIds = [
      ...new Set(
        messages
          .map((message) => message.replyToId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (replyToIds.length === 0) return messages;

    const originals = await this.messageRepository.find({
      where: { id: In(replyToIds) },
      select: REPLY_PREVIEW_FIELDS,
      relations: { sender: true },
    });
    const originalById = new Map(
      originals.map((original) => {
        original.content = original.content.slice(0, MAX_REPLY_PREVIEW_LENGTH);
        return [original.id, original];
      }),
    );

    for (const message of messages) {
      if (message.replyToId) {
        message.replyTo = originalById.get(message.replyToId) ?? null;
      }
    }

    return messages;
  }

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
      // Không nhận base64: nhét ảnh vào database làm bảng messages phình rất nhanh.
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

    if (content.trim().length === 0) {
      throw new BadRequestException('Tin nhắn không được để trống');
    }

    return { type, content, ...empty };
  }

  async findByConversation(
    conversationId: string,
    { before, limit = DEFAULT_MESSAGE_PAGE_SIZE }: FindMessagesQueryDto = {},
  ) {
    if (!isUUID(conversationId)) {
      return { messages: [] as Message[], hasMore: false };
    }

    const inMainChat = { conversationId, threadId: IsNull() };
    let where: FindOptionsWhere<Message> | FindOptionsWhere<Message>[] =
      inMainChat;

    if (before) {
      const cursor = await this.messageRepository.findOne({
        where: { id: before, conversationId },
      });

      if (!cursor) {
        throw new NotFoundException('Không tìm thấy tin nhắn mốc');
      }

      // Hai tin có thể trùng đúng từng mili-giây nên khi bằng nhau thì so tiếp theo id.
      where = [
        { ...inMainChat, createdAt: LessThan(cursor.createdAt) },
        {
          ...inMainChat,
          createdAt: cursor.createdAt,
          id: LessThan(cursor.id),
        },
      ];
    }

    // Lấy dư 1 tin để biết còn tin cũ hơn không; xếp MỚI -> CŨ để take cắt đúng các tin gần mốc.
    const rows = await this.messageRepository.find({
      where,
      relations: WITH_SENDER_READS_AND_REACTIONS,
      order: { createdAt: 'DESC', id: 'DESC' },
      take: limit + 1,
    });

    const hasMore = rows.length > limit;

    const messages = await this.attachReplyTo(rows.slice(0, limit).reverse());
    await this.attachThreads(messages);

    return { messages, hasMore };
  }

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

    await this.attachReplyTo([message]);

    return message;
  }

  async update(messageId: string, senderId: string, content: string) {
    const message = await this.assertOwnedMessage(messageId, senderId);
    if (content === message.content) return this.findOne(messageId);

    await this.messageRepository.update(messageId, {
      content,
      editedAt: new Date(),
    });
    await this.mentionRepository.delete({ messageId });
    await this.saveMentions({
      id: messageId,
      conversationId: message.conversationId,
      senderId,
      content,
    });

    return this.findOne(messageId);
  }

  // asModerator: chủ / quản trị viên channel được xoá tin của người khác.
  async remove(messageId: string, userId: string, asModerator = false) {
    const message = await this.findExistingMessage(messageId);
    if (message.senderId !== userId && !asModerator) {
      throw new ForbiddenException(
        'Bạn chỉ thao tác được với tin nhắn của mình',
      );
    }

    // Xoá tin gốc thì các tin trả lời bị xoá theo nhờ ON DELETE CASCADE.
    await this.messageRepository.delete(messageId);

    const threadId = message.threadId ?? null;
    const summaries = threadId
      ? await this.findThreadSummaries([threadId])
      : undefined;

    return {
      message: 'Đã xoá tin nhắn',
      messageId,
      conversationId: message.conversationId,
      threadId,
      thread: (threadId && summaries?.get(threadId)) || null,
    };
  }

  // LIKE '%từ khoá%' không dùng được index nên quét toàn bộ tin của các cuộc trò chuyện đó; dữ liệu lớn thì chuyển sang FULLTEXT.
  async search(
    conversationIds: string[],
    keyword: string,
    limit = 20,
    before?: string,
  ) {
    const text = keyword.trim();
    if (conversationIds.length === 0 || text.length === 0) {
      return { messages: [] as Message[], hasMore: false };
    }

    // `%` và `_` là ký tự đặc biệt của LIKE; người dùng gõ "50%" thì phải hiểu là chữ "50%".
    const pattern = `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
    const inConversations = In(conversationIds);

    let olderThanCursor: FindOptionsWhere<Message>[] = [{}];
    if (before) {
      const cursor = await this.messageRepository.findOne({
        where: { id: before, conversationId: inConversations },
      });
      if (!cursor) {
        throw new NotFoundException('Không tìm thấy tin nhắn mốc');
      }
      olderThanCursor = [
        { createdAt: LessThan(cursor.createdAt) },
        { createdAt: cursor.createdAt, id: LessThan(cursor.id) },
      ];
    }

    const pageSize = Math.min(limit, MAX_SEARCH_RESULTS);
    const rows = await this.messageRepository.find({
      where: olderThanCursor.flatMap((older) => [
        { conversationId: inConversations, content: Like(pattern), ...older },
        { conversationId: inConversations, fileName: Like(pattern), ...older },
      ]),
      select: SEARCH_RESULT_FIELDS,
      relations: { sender: true },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: pageSize + 1,
    });

    return {
      messages: rows.slice(0, pageSize),
      hasMore: rows.length > pageSize,
    };
  }

  async findPinned(conversationId: string) {
    if (!isUUID(conversationId)) {
      return [] as Message[];
    }

    const messages = await this.messageRepository.find({
      where: { conversationId, pinnedAt: Not(IsNull()) },
      relations: WITH_SENDER_READS_AND_REACTIONS,
      order: { pinnedAt: 'DESC', id: 'DESC' },
    });

    return this.attachReplyTo(messages);
  }

  // Ghim tin đã ghim (hoặc bỏ ghim tin chưa ghim) thì không đổi gì để bấm hai lần không sinh lỗi.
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

  // Trả về TOÀN BỘ reaction hiện có (không phải phần thay đổi) để client lỡ nhận thiếu sự kiện cũng không bị lệch.
  async toggleReaction(messageId: string, userId: string, emoji: string) {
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
        // Bấm hai lần thật nhanh sẽ gặp khoá chính trùng; reaction đã có nên không coi là lỗi.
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

  async markConversationAsRead(conversationId: string, userId: string) {
    if (!isUUID(conversationId)) {
      return { messageIds: [] as string[] };
    }

    const messagesFromOthers = await this.messageRepository.find({
      where: { conversationId, senderId: Not(userId) },
      relations: { reads: true },
    });

    const unreadMessages = messagesFromOthers.filter(
      (message) => !message.isReadBy(userId),
    );

    await this.readRepository.save(
      unreadMessages.map((message) =>
        this.readRepository.create({ messageId: message.id, userId }),
      ),
    );

    return { messageIds: unreadMessages.map((message) => message.id) };
  }

  async markAsUnreadFrom(messageId: string, userId: string) {
    const target = await this.findOne(messageId);

    if (target.senderId === userId) {
      throw new BadRequestException(
        'Chỉ đánh dấu chưa đọc được tin của người khác',
      );
    }

    if (target.threadId) {
      throw new BadRequestException(
        'Không đánh dấu chưa đọc được tin trong thread',
      );
    }

    // Trùng mili-giây thì so tiếp theo id (giống phân trang ở findByConversation).
    const newerOrSame = await this.messageRepository.find({
      where: [
        {
          conversationId: target.conversationId,
          threadId: IsNull(),
          senderId: Not(userId),
          createdAt: MoreThan(target.createdAt),
        },
        {
          conversationId: target.conversationId,
          threadId: IsNull(),
          senderId: Not(userId),
          createdAt: target.createdAt,
          id: Not(LessThan(target.id)),
        },
      ],
      relations: { reads: true, mentions: true },
      select: {
        id: true,
        reads: { messageId: true, userId: true },
        mentions: { messageId: true, userId: true },
      },
    });

    const unread = newerOrSame.filter((message) => message.isReadBy(userId));
    const messageIds = unread.map((message) => message.id);
    const mentionCount = unread.filter((message) =>
      message.isMentioning(userId),
    ).length;

    if (messageIds.length > 0) {
      await this.readRepository.delete({
        userId,
        messageId: In(messageIds),
      });
    }

    return {
      conversationId: target.conversationId,
      messageIds,
      mentionCount,
    };
  }

  private async findExistingMessage(messageId: string) {
    const message = isUUID(messageId)
      ? await this.messageRepository.findOne({ where: { id: messageId } })
      : null;

    if (!message) {
      throw new NotFoundException('Không tìm thấy tin nhắn');
    }

    return message;
  }

  private async assertOwnedMessage(messageId: string, senderId: string) {
    const message = await this.findExistingMessage(messageId);
    if (message.senderId !== senderId) {
      throw new ForbiddenException(
        'Bạn chỉ thao tác được với tin nhắn của mình',
      );
    }

    return message;
  }
}
