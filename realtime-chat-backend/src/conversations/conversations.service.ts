import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { In, IsNull, Not, Repository } from 'typeorm';

import { Message } from '../messages/entities/message.entity';
import { User } from '../users/entities/user.entity';
import {
  GENERAL_CHANNEL_NAME,
  isValidChannelName,
  normalizeChannelName,
} from './channel-name';
import { ConversationEvents } from './conversation-events';
import { AddMembersDto } from './dto/add-members.dto';
import { CreateChannelDto } from './dto/create-channel.dto';
import { UpdateChannelDto } from './dto/update-channel.dto';
import { ChannelAdmin } from './entities/channel-admin.entity';
import { Conversation, ConversationType } from './entities/conversation.entity';

const WITH_PARTICIPANTS_AND_LAST_MESSAGE = {
  participants: true,
  lastMessage: { reads: true },
} as const;

// id từ WebSocket không qua ValidationPipe: id undefined làm TypeORM bỏ điều kiện where và trả dòng đầu tiên của bảng, nên phải kiểm tra isUUID.
@Injectable()
export class ConversationsService implements OnModuleInit {
  constructor(
    @InjectRepository(Conversation)
    private readonly conversationRepository: Repository<Conversation>,
    @InjectRepository(Message)
    private readonly messageRepository: Repository<Message>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(ChannelAdmin)
    private readonly adminRepository: Repository<ChannelAdmin>,
    private readonly events: ConversationEvents,
  ) {}

  async onModuleInit() {
    await this.ensureGeneralChannel();
    await this.backfillCreatorAdmins();
  }

  async createOrGet(userId: string, participantId: string) {
    if (userId === participantId) {
      throw new BadRequestException('Không thể tự trò chuyện với chính mình');
    }

    const existing = await this.findBetweenUsers(userId, participantId);
    if (existing) {
      return existing;
    }

    const users = await this.userRepository.find({
      where: { id: In([userId, participantId]), deletedAt: IsNull() },
    });
    if (users.length !== 2) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const conversation = await this.conversationRepository.save(
      this.conversationRepository.create({ participants: users }),
    );

    return this.findOne(conversation.id);
  }

  async findAllByUserId(userId: string) {
    const conversations = await this.findConversationsOfUser(userId);
    if (conversations.length === 0) {
      return [];
    }

    const messagesFromOthers = await this.messageRepository.find({
      where: {
        conversationId: In(conversations.map((c) => c.id)),
        senderId: Not(userId),
      },
      relations: { reads: true, mentions: true },
    });

    const unreadMessages = messagesFromOthers.filter(
      (message) => !message.isReadBy(userId),
    );
    const myThreadIds = await this.findJoinedThreadIds(unreadMessages, userId);

    for (const conversation of conversations) {
      // Trong channel, trả lời ở thread không liên quan tới mình thì không tính là chưa đọc.
      const unread = unreadMessages.filter(
        (message) =>
          message.conversationId === conversation.id &&
          (!message.threadId ||
            conversation.type === ConversationType.DIRECT ||
            message.isMentioning(userId) ||
            myThreadIds.has(message.threadId)),
      );
      conversation.unreadCount = unread.length;
      conversation.unreadMentionCount = unread.filter((message) =>
        message.isMentioning(userId),
      ).length;
    }

    return conversations;
  }

  // Thread mà mình viết tin gốc hoặc đã trả lời; quy tắc phải giống isThreadReplyForMe ở frontend.
  private async findJoinedThreadIds(messages: Message[], userId: string) {
    const threadIds = [
      ...new Set(
        messages
          .map((message) => message.threadId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    if (threadIds.length === 0) return new Set<string>();

    const mine = await this.messageRepository.find({
      where: [
        { id: In(threadIds), senderId: userId },
        { threadId: In(threadIds), senderId: userId },
      ],
      select: { id: true, threadId: true },
    });

    return new Set(mine.map((message) => message.threadId ?? message.id));
  }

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

  private async findBetweenUsers(userId: string, participantId: string) {
    const conversations = await this.findConversationsOfUser(userId);

    return (
      conversations.find(
        (conversation) =>
          conversation.type === ConversationType.DIRECT &&
          conversation.participants.some((p) => p.id === participantId),
      ) ?? null
    );
  }

  async findById(conversationId: string) {
    if (!isUUID(conversationId)) {
      return null;
    }

    const conversation = await this.conversationRepository.findOne({
      where: { id: conversationId },
      relations: WITH_PARTICIPANTS_AND_LAST_MESSAGE,
    });
    if (conversation) {
      await this.attachAdminIds([conversation]);
    }

    return conversation;
  }

  // Gộp 'không tồn tại' và 'không phải thành viên' để người ngoài không dò được id.
  async findByIdForUser(conversationId: string, userId: string) {
    const conversation = await this.findById(conversationId);
    const isParticipant = conversation?.participants.some(
      (participant) => participant.id === userId,
    );

    return conversation && isParticipant ? conversation : null;
  }

  // Người ngoài cũng nhận 404 (không phải 403) để không dò được id nào có thật.
  async findOneForUser(conversationId: string, userId: string) {
    const conversation = await this.findByIdForUser(conversationId, userId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    return conversation;
  }

  async findOne(conversationId: string) {
    const conversation = await this.findById(conversationId);
    if (!conversation) {
      throw new NotFoundException('Không tìm thấy cuộc trò chuyện');
    }

    return conversation;
  }

  updateLastMessage(conversationId: string, messageId: string) {
    return this.conversationRepository.update(conversationId, {
      lastMessageId: messageId,
      lastMessageAt: new Date(),
    });
  }

  async remove(conversationId: string, userId: string) {
    const conversation = await this.findOneForUser(conversationId, userId);

    if (conversation.type === ConversationType.CHANNEL) {
      if (conversation.name === GENERAL_CHANNEL_NAME) {
        throw new BadRequestException('Không thể xoá #general');
      }
      if (!conversation.adminIds?.includes(userId)) {
        throw new ForbiddenException('Chỉ quản trị viên mới được xoá channel');
      }
    }

    // Tin nhắn, lượt đọc, reaction bị xoá theo nhờ ON DELETE CASCADE.
    await this.conversationRepository.delete(conversationId);

    if (conversation.type === ConversationType.CHANNEL) {
      this.events.emitRemoved({
        conversationId,
        userIds: conversation.participants.map((member) => member.id),
      });
    }

    return { message: 'Đã xoá cuộc trò chuyện' };
  }

  async createChannel(userId: string, dto: CreateChannelDto) {
    const name = this.parseChannelName(dto.name);
    await this.assertChannelNameFree(name);

    const memberIds = [...new Set([userId, ...(dto.memberIds ?? [])])];
    const members = await this.userRepository.find({
      where: { id: In(memberIds), deletedAt: IsNull() },
    });
    if (members.length !== memberIds.length) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    const saved = await this.conversationRepository.save(
      this.conversationRepository.create({
        type: ConversationType.CHANNEL,
        name,
        description: dto.description?.trim() || null,
        isPrivate: dto.isPrivate ?? false,
        createdById: userId,
        participants: members,
      }),
    );

    await this.adminRepository.save(
      this.adminRepository.create({ conversationId: saved.id, userId }),
    );

    const channel = await this.findOne(saved.id);
    this.events.emitUpdated(channel);

    return channel;
  }

  // Danh sách channel công khai để duyệt và tham gia; channel riêng tư không bao giờ lộ ra đây.
  async findPublicChannels(userId: string) {
    const channels = await this.conversationRepository.find({
      where: { type: ConversationType.CHANNEL, isPrivate: false },
      relations: { participants: true },
      order: { name: 'ASC' },
    });

    return channels.map((channel) => ({
      id: channel.id,
      name: channel.name,
      description: channel.description,
      memberCount: channel.participants.length,
      isMember: channel.participants.some((member) => member.id === userId),
    }));
  }

  async joinChannel(userId: string, conversationId: string) {
    const channel = await this.loadChannelWithMembers(conversationId);
    const isMember = channel.participants.some((m) => m.id === userId);

    // Channel riêng tư: người ngoài nhận 404 như thể không tồn tại.
    if (channel.isPrivate && !isMember) {
      throw new NotFoundException('Không tìm thấy channel');
    }
    if (!isMember) {
      await this.addMembersToChannel(channel, [userId]);
    }

    return this.findOne(conversationId);
  }

  async leaveChannel(userId: string, conversationId: string) {
    const channel = await this.loadChannelWithMembers(conversationId);
    if (!channel.participants.some((m) => m.id === userId)) {
      throw new NotFoundException('Không tìm thấy channel');
    }
    if (channel.name === GENERAL_CHANNEL_NAME) {
      throw new BadRequestException('Không thể rời #general');
    }
    if (await this.isLastAdmin(conversationId, userId)) {
      throw new BadRequestException(
        'Bạn là quản trị viên duy nhất: hãy chỉ định thêm quản trị viên khác hoặc xoá channel trước khi rời',
      );
    }

    channel.participants = channel.participants.filter((m) => m.id !== userId);
    await this.conversationRepository.save(channel);
    await this.adminRepository.delete({ conversationId, userId });

    this.events.emitRemoved({ conversationId, userIds: [userId] });
    this.events.emitUpdated(await this.findOne(conversationId));

    return { message: 'Đã rời channel' };
  }

  // Dùng khi xoá tài khoản nên rời được cả #general; chat 1-1 thì giữ lại cho người kia.
  async leaveAllChannels(userId: string) {
    const conversations = await this.findConversationsOfUser(userId);
    const channels = conversations.filter(
      (conversation) => conversation.type === ConversationType.CHANNEL,
    );

    // Kiểm tra hết trước khi rời, để bị từ chối thì chưa có gì thay đổi.
    const blocking = channels.filter(
      ({ adminIds }) => adminIds?.length === 1 && adminIds[0] === userId,
    );
    if (blocking.length > 0) {
      const names = blocking.map((channel) => `#${channel.name}`).join(', ');
      throw new BadRequestException(
        `Bạn là quản trị viên duy nhất của ${names}: hãy chỉ định thêm quản trị viên khác hoặc xoá channel trước`,
      );
    }

    for (const { id } of channels) {
      const channel = await this.loadChannelWithMembers(id);
      channel.participants = channel.participants.filter(
        (m) => m.id !== userId,
      );
      await this.conversationRepository.save(channel);
      await this.adminRepository.delete({ conversationId: id, userId });

      this.events.emitRemoved({ conversationId: id, userIds: [userId] });
      this.events.emitUpdated(await this.findOne(id));
    }
  }

  async addMembers(userId: string, conversationId: string, dto: AddMembersDto) {
    const channel = await this.loadChannelWithMembers(conversationId);
    if (!channel.participants.some((m) => m.id === userId)) {
      throw new NotFoundException('Không tìm thấy channel');
    }
    // Channel công khai ai cũng tự vào được nên ai trong đó cũng mời được; channel riêng tư thì chỉ chủ / quản trị viên.
    if (channel.isPrivate) {
      await this.assertIsAdmin(channel, userId);
    }

    const existingIds = new Set(channel.participants.map((m) => m.id));
    const newIds = [...new Set(dto.userIds)].filter(
      (id) => !existingIds.has(id),
    );
    await this.addMembersToChannel(channel, newIds);

    return this.findOne(conversationId);
  }

  async updateChannel(
    userId: string,
    conversationId: string,
    dto: UpdateChannelDto,
  ) {
    const channel = await this.loadChannelWithMembers(conversationId);
    if (!channel.participants.some((m) => m.id === userId)) {
      throw new NotFoundException('Không tìm thấy channel');
    }
    await this.assertIsAdmin(channel, userId);

    if (dto.name !== undefined) {
      const name = this.parseChannelName(dto.name);
      if (name !== channel.name) {
        if (channel.name === GENERAL_CHANNEL_NAME) {
          throw new BadRequestException('Không thể đổi tên #general');
        }
        await this.assertChannelNameFree(name);
        channel.name = name;
      }
    }
    if (dto.description !== undefined) {
      channel.description = dto.description.trim() || null;
    }
    await this.conversationRepository.save(channel);

    const updated = await this.findOne(conversationId);
    this.events.emitUpdated(updated);

    return updated;
  }

  async removeMember(userId: string, conversationId: string, targetId: string) {
    const channel = await this.loadChannelAsMember(conversationId, userId);
    await this.assertIsAdmin(channel, userId);

    if (targetId === userId) {
      throw new BadRequestException('Muốn rời channel thì dùng chức năng rời');
    }
    if (!channel.participants.some((m) => m.id === targetId)) {
      throw new NotFoundException('Người này không ở trong channel');
    }

    channel.participants = channel.participants.filter(
      (m) => m.id !== targetId,
    );
    await this.conversationRepository.save(channel);
    await this.adminRepository.delete({ conversationId, userId: targetId });

    this.events.emitRemoved({ conversationId, userIds: [targetId] });
    const updated = await this.findOne(conversationId);
    this.events.emitUpdated(updated);

    return updated;
  }

  async setAdmin(
    userId: string,
    conversationId: string,
    targetId: string,
    isAdmin: boolean,
  ) {
    const channel = await this.loadChannelAsMember(conversationId, userId);
    await this.assertIsAdmin(channel, userId);

    if (!channel.participants.some((m) => m.id === targetId)) {
      throw new NotFoundException('Người này không ở trong channel');
    }

    if (isAdmin) {
      await this.adminRepository.save(
        this.adminRepository.create({ conversationId, userId: targetId }),
      );
    } else {
      if (await this.isLastAdmin(conversationId, targetId)) {
        throw new BadRequestException(
          'Channel phải còn ít nhất một quản trị viên',
        );
      }
      await this.adminRepository.delete({ conversationId, userId: targetId });
    }

    const updated = await this.findOne(conversationId);
    this.events.emitUpdated(updated);

    return updated;
  }

  async canModerate(conversation: Conversation, userId: string) {
    if (conversation.type !== ConversationType.CHANNEL) {
      return false;
    }

    return this.isAdmin(conversation.id, userId);
  }

  private async isAdmin(conversationId: string, userId: string) {
    const admin = await this.adminRepository.findOne({
      where: { conversationId, userId },
    });

    return Boolean(admin);
  }

  private async isLastAdmin(conversationId: string, userId: string) {
    const admins = await this.adminRepository.find({
      where: { conversationId },
    });

    return admins.length === 1 && admins[0].userId === userId;
  }

  private async assertIsAdmin(channel: Conversation, userId: string) {
    if (!(await this.isAdmin(channel.id, userId))) {
      throw new ForbiddenException(
        'Chỉ quản trị viên channel mới có quyền này',
      );
    }
  }

  private async loadChannelAsMember(conversationId: string, userId: string) {
    const channel = await this.loadChannelWithMembers(conversationId);
    if (!channel.participants.some((m) => m.id === userId)) {
      throw new NotFoundException('Không tìm thấy channel');
    }

    return channel;
  }

  // Channel tạo trước khi có vai trò chưa có dòng admin nào; cho người tạo (nếu còn trong channel) làm admin.
  private async backfillCreatorAdmins() {
    const channels = await this.conversationRepository.find({
      where: { type: ConversationType.CHANNEL },
      relations: { participants: true },
    });
    const admins = await this.adminRepository.find();
    const hasAdmin = new Set(admins.map((admin) => admin.conversationId));

    for (const channel of channels) {
      const creatorStays = channel.participants.some(
        (m) => m.id === channel.createdById,
      );
      if (channel.createdById && !hasAdmin.has(channel.id) && creatorStays) {
        await this.adminRepository.save(
          this.adminRepository.create({
            conversationId: channel.id,
            userId: channel.createdById,
          }),
        );
      }
    }
  }

  // Người mới đăng ký tự vào #general, giống Slack.
  async joinDefaultChannel(userId: string) {
    const general = await this.conversationRepository.findOne({
      where: { name: GENERAL_CHANNEL_NAME },
      relations: { participants: true },
    });
    if (!general || general.participants.some((m) => m.id === userId)) {
      return;
    }

    await this.addMembersToChannel(general, [userId]);
  }

  private async ensureGeneralChannel() {
    const existing = await this.conversationRepository.findOne({
      where: { name: GENERAL_CHANNEL_NAME },
      select: { id: true },
    });
    if (existing) {
      return;
    }

    const users = await this.userRepository.find({
      where: { deletedAt: IsNull() },
    });
    await this.conversationRepository.save(
      this.conversationRepository.create({
        type: ConversationType.CHANNEL,
        name: GENERAL_CHANNEL_NAME,
        description: 'Kênh chung cho mọi người',
        participants: users,
      }),
    );
  }

  private parseChannelName(raw: string) {
    const name = normalizeChannelName(raw);
    if (!isValidChannelName(name)) {
      throw new BadRequestException(
        'Tên channel chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới (tối đa 80 ký tự)',
      );
    }

    return name;
  }

  private async assertChannelNameFree(name: string) {
    const taken = await this.conversationRepository.findOne({
      where: { name },
      select: { id: true },
    });
    if (taken) {
      throw new ConflictException('Tên channel đã được dùng');
    }
  }

  // Chỉ nạp participants (không nạp lastMessage) để save() không đụng tới tin nhắn cuối.
  private async loadChannelWithMembers(conversationId: string) {
    const channel = isUUID(conversationId)
      ? await this.conversationRepository.findOne({
          where: { id: conversationId },
          relations: { participants: true },
        })
      : null;
    if (!channel || channel.type !== ConversationType.CHANNEL) {
      throw new NotFoundException('Không tìm thấy channel');
    }

    return channel;
  }

  private async addMembersToChannel(channel: Conversation, userIds: string[]) {
    if (userIds.length === 0) {
      return;
    }

    const users = await this.userRepository.find({
      where: { id: In(userIds), deletedAt: IsNull() },
    });
    if (users.length !== userIds.length) {
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    channel.participants = [...channel.participants, ...users];
    await this.conversationRepository.save(channel);

    this.events.emitUpdated(await this.findOne(channel.id));
  }

  // Làm 2 bước vì lọc và nạp participants trong cùng một truy vấn sẽ chỉ còn lại chính user đó, mất người kia.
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

    const conversations = await this.conversationRepository.find({
      where: { id: In(mine.map((conversation) => conversation.id)) },
      relations: WITH_PARTICIPANTS_AND_LAST_MESSAGE,
      order: { lastMessageAt: 'DESC', createdAt: 'DESC' },
    });

    return this.attachAdminIds(conversations);
  }

  private async attachAdminIds(conversations: Conversation[]) {
    const channels = conversations.filter(
      (conversation) => conversation.type === ConversationType.CHANNEL,
    );
    if (channels.length === 0) {
      return conversations;
    }

    const admins = await this.adminRepository.find({
      where: { conversationId: In(channels.map((channel) => channel.id)) },
    });
    for (const channel of channels) {
      channel.adminIds = admins
        .filter((admin) => admin.conversationId === channel.id)
        .map((admin) => admin.userId);
    }

    return conversations;
  }
}
