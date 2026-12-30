import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';

import { ConversationEvents } from '../conversations/conversation-events';
import { ConversationsService } from '../conversations/conversations.service';
import {
  Conversation,
  ConversationType,
} from '../conversations/entities/conversation.entity';
import { MessagesService } from '../messages/messages.service';
import { ModerationService } from '../moderation/moderation.service';
import { UpdateStatusDto } from '../users/dto/update-status.dto';
import { UserEvents } from '../users/user-events';
import { UsersService } from '../users/users.service';
import type {
  ChatServer,
  ChatSocket,
  DeleteMessagePayload,
  JoinConversationPayload,
  MarkAsReadPayload,
  MarkAsUnreadPayload,
  PinMessagePayload,
  SendMessagePayload,
  ToggleReactionPayload,
  TypingPayload,
  UpdateMessagePayload,
} from './chat.types';
import {
  getUserId,
  getUserRoom,
  toErrorResponse,
  unauthorized,
} from './chat.helpers';
import { PresenceService } from './presence.service';
import { WsAuthService } from './ws-auth.service';

@WebSocketGateway({
  cors: { origin: '*' },
})
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: ChatServer;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly messagesService: MessagesService,
    private readonly conversationsService: ConversationsService,
    private readonly usersService: UsersService,
    private readonly presenceService: PresenceService,
    private readonly wsAuthService: WsAuthService,
    private readonly moderationService: ModerationService,
    private readonly conversationEvents: ConversationEvents,
    private readonly userEvents: UserEvents,
  ) {}

  // Middleware chạy trước khi kết nối được thiết lập, nên token sai thì client không connect được.
  afterInit(server: ChatServer) {
    this.conversationEvents.onUpdated((conversation) => {
      this.emitToParticipants(
        conversation,
        'conversationUpdated',
        conversation,
      );
    });

    this.conversationEvents.onRemoved(({ conversationId, userIds }) => {
      const rooms = userIds.map((userId) => getUserRoom(userId));
      if (rooms.length === 0) {
        return;
      }

      this.server.to(rooms).emit('conversationRemoved', { conversationId });
      // Rời luôn room của đoạn chat để socket không còn nhận tin của channel này.
      this.server.in(rooms).socketsLeave(conversationId);
    });

    this.userEvents.onUpdated((user) => {
      this.server.emit('userUpdated', {
        userId: user.id,
        name: user.name,
        avatar: user.avatar,
        deleted: Boolean(user.deletedAt),
      });

      if (user.deletedAt) {
        this.server.in(getUserRoom(user.id)).disconnectSockets(true);
      }
    });

    server.use((socket, next) => {
      this.wsAuthService
        .authenticate(socket)
        .then((userId) => {
          if (!userId) {
            next(new Error('Token không hợp lệ hoặc đã hết hạn'));

            return;
          }

          socket.data.userId = userId;
          next();
        })
        .catch((error: unknown) => {
          this.logger.error(
            `Lỗi khi xác thực socket: ${error instanceof Error ? error.message : 'không rõ'}`,
          );
          next(new Error('Xác thực thất bại'));
        });
    });
  }

  async handleConnection(client: ChatSocket) {
    const userId = getUserId(client);
    if (!userId) {
      client.disconnect(true);

      return;
    }

    this.logger.log(`Socket kết nối: ${client.id} (user ${userId})`);

    await client.join(getUserRoom(userId));
    this.presenceService.addSocket(userId, client.id);

    this.server.emit('presence:update', { userId, online: true });

    client.emit('presence:list', {
      onlineUserIds: this.presenceService.getOnlineUserIds(),
    });
  }

  handleDisconnect(client: ChatSocket) {
    this.logger.log(`Socket ngắt kết nối: ${client.id}`);

    const result = this.presenceService.removeSocket(client.id);
    if (!result) {
      return; // socket bị từ chối lúc handshake, chưa gắn với user nào
    }

    this.server.emit('presence:update', {
      userId: result.userId,
      online: result.isOnline,
    });
  }

  @SubscribeMessage('updateStatus')
  async handleUpdateStatus(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: UpdateStatusDto,
  ) {
    const userId = getUserId(client);
    if (!userId) {
      return unauthorized();
    }

    try {
      const user = await this.usersService.updateStatus(userId, payload);
      const status = {
        statusEmoji: user.statusEmoji ?? '',
        statusText: user.statusText ?? '',
      };

      this.server.emit('userStatusUpdate', { userId, ...status });

      return { status: 'updated', ...status };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Đổi trạng thái thất bại');
    }
  }

  @SubscribeMessage('joinConversation')
  async handleJoinConversation(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: JoinConversationPayload,
  ) {
    const userId = getUserId(client);
    if (!userId) {
      return unauthorized();
    }

    const conversationId = payload?.conversationId;
    if (!conversationId) {
      return { status: 'error', message: 'Thiếu conversationId' };
    }

    const conversation = await this.conversationsService.findByIdForUser(
      conversationId,
      userId,
    );
    if (!conversation) {
      return {
        status: 'error',
        message: 'Không có quyền vào cuộc trò chuyện này',
      };
    }

    await client.join(conversationId);

    this.logger.log(`Socket ${client.id} vào phòng ${conversationId}`);

    return { status: 'joined', conversationId };
  }

  @SubscribeMessage('sendMessage')
  async handleSendMessage(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: SendMessagePayload,
  ) {
    const senderId = getUserId(client);
    if (!senderId) {
      return unauthorized();
    }

    try {
      const conversation = await this.conversationsService.findByIdForUser(
        payload.conversationId,
        senderId,
      );
      if (!conversation) {
        return {
          status: 'error',
          message: 'Không có quyền gửi vào cuộc trò chuyện này',
        };
      }

      // Chỉ chặn theo thành viên còn lại của cuộc trò chuyện, không dùng id từ payload.
      const otherParticipants =
        conversation.type === ConversationType.DIRECT
          ? conversation.participants.filter(
              (participant) => participant.id !== senderId,
            )
          : [];
      for (const other of otherParticipants) {
        if (other.deletedAt) {
          return { status: 'error', message: 'Tài khoản này đã bị xoá' };
        }
        if (await this.moderationService.isBlockedBetween(senderId, other.id)) {
          return {
            status: 'error',
            message: 'Không thể gửi tin nhắn cho người này',
          };
        }
      }

      const message = await this.messagesService.create(senderId, payload);

      // Trả lời trong thread không hiện ở khung chat chính nên không đổi tin cuối ở sidebar.
      if (!message.threadId) {
        await this.conversationsService.updateLastMessage(
          payload.conversationId,
          message.id,
        );
      }

      this.emitToParticipants(conversation, 'newMessage', message);

      return { status: 'sent', message };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Gửi tin nhắn thất bại');
    }
  }

  @SubscribeMessage('updateMessage')
  async handleUpdateMessage(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: UpdateMessagePayload,
  ) {
    const senderId = getUserId(client);
    if (!senderId) {
      return unauthorized();
    }

    try {
      const target = await this.messagesService.findOne(payload?.messageId);
      const conversation = await this.conversationsService.findByIdForUser(
        target.conversationId,
        senderId,
      );
      if (!conversation) {
        return {
          status: 'error',
          message: 'Không có quyền sửa tin ở cuộc trò chuyện này',
        };
      }

      const message = await this.messagesService.update(
        target.id,
        senderId,
        payload.content,
      );

      // Phòng lấy từ chính tin nhắn, không lấy từ payload.
      this.server.to(message.conversationId).emit('messageUpdated', message);

      return { status: 'updated', message };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Sửa tin nhắn thất bại');
    }
  }

  @SubscribeMessage('deleteMessage')
  async handleDeleteMessage(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: DeleteMessagePayload,
  ) {
    const senderId = getUserId(client);
    if (!senderId) {
      return unauthorized();
    }

    try {
      const target = await this.messagesService.findOne(payload?.messageId);
      const conversation = await this.conversationsService.findByIdForUser(
        target.conversationId,
        senderId,
      );
      if (!conversation) {
        return {
          status: 'error',
          message: 'Không có quyền xoá tin ở cuộc trò chuyện này',
        };
      }

      const asModerator = await this.conversationsService.canModerate(
        conversation,
        senderId,
      );
      const { conversationId, threadId, thread } =
        await this.messagesService.remove(target.id, senderId, asModerator);

      this.server.to(conversationId).emit('messageDeleted', {
        messageId: payload.messageId,
        threadId,
        thread,
      });

      return { status: 'deleted', messageId: payload.messageId };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Xoá tin nhắn thất bại');
    }
  }

  @SubscribeMessage('toggleReaction')
  async handleToggleReaction(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: ToggleReactionPayload,
  ) {
    const userId = getUserId(client);
    if (!userId) {
      return unauthorized();
    }

    try {
      const message = await this.messagesService.findOne(payload?.messageId);

      const conversation = await this.conversationsService.findByIdForUser(
        message.conversationId,
        userId,
      );
      if (!conversation) {
        return {
          status: 'error',
          message: 'Không có quyền thả emoji ở cuộc trò chuyện này',
        };
      }

      const reactions = await this.messagesService.toggleReaction(
        message.id,
        userId,
        payload.emoji,
      );

      this.server.to(message.conversationId).emit('reactionUpdated', {
        conversationId: message.conversationId,
        messageId: message.id,
        reactions,
      });

      return { status: 'ok', reactions };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Thả emoji thất bại');
    }
  }

  @SubscribeMessage('pinMessage')
  async handlePinMessage(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: PinMessagePayload,
  ) {
    const userId = getUserId(client);
    if (!userId) {
      return unauthorized();
    }

    try {
      const target = await this.messagesService.findOne(payload?.messageId);

      const conversation = await this.conversationsService.findByIdForUser(
        target.conversationId,
        userId,
      );
      if (!conversation) {
        return {
          status: 'error',
          message: 'Không có quyền ghim tin ở cuộc trò chuyện này',
        };
      }

      // Payload WebSocket không qua ValidationPipe nên chỉ coi `true` là ghim.
      const message = await this.messagesService.setPinned(
        target.id,
        userId,
        payload.pinned === true,
      );

      this.server.to(message.conversationId).emit('messageUpdated', message);

      return { status: 'ok', message };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Ghim tin nhắn thất bại');
    }
  }

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: TypingPayload,
  ) {
    const userId = getUserId(client);
    if (!userId) {
      return unauthorized();
    }

    // Bắn theo từng phím gõ nên không truy vấn DB; vào được phòng là đã qua kiểm tra thành viên.
    if (!payload?.conversationId || !client.rooms.has(payload.conversationId)) {
      return { status: 'error', message: 'Chưa vào cuộc trò chuyện này' };
    }

    client.to(payload.conversationId).emit('userTyping', {
      conversationId: payload.conversationId,
      userId,
      isTyping: payload.isTyping,
    });

    return { status: 'ok' };
  }

  @SubscribeMessage('markAsRead')
  async handleMarkAsRead(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: MarkAsReadPayload,
  ) {
    const userId = getUserId(client);
    if (!userId) {
      return unauthorized();
    }

    const conversationId = payload?.conversationId;
    if (!conversationId) {
      return { status: 'error', message: 'Thiếu conversationId' };
    }

    try {
      const conversation = await this.conversationsService.findByIdForUser(
        conversationId,
        userId,
      );
      if (!conversation) {
        return {
          status: 'error',
          message: 'Không có quyền đọc cuộc trò chuyện này',
        };
      }

      const { messageIds } = await this.messagesService.markConversationAsRead(
        conversationId,
        userId,
      );

      if (messageIds.length > 0) {
        this.server.to(conversationId).emit('messagesRead', {
          conversationId,
          userId,
          messageIds,
        });
      }

      return { status: 'ok', messageIds };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Đánh dấu đã đọc thất bại');
    }
  }

  @SubscribeMessage('markAsUnread')
  async handleMarkAsUnread(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: MarkAsUnreadPayload,
  ) {
    const userId = getUserId(client);
    if (!userId) {
      return unauthorized();
    }

    try {
      const target = await this.messagesService.findOne(payload?.messageId);

      const conversation = await this.conversationsService.findByIdForUser(
        target.conversationId,
        userId,
      );
      if (!conversation) {
        return {
          status: 'error',
          message: 'Không có quyền ở cuộc trò chuyện này',
        };
      }

      const { conversationId, messageIds, mentionCount } =
        await this.messagesService.markAsUnreadFrom(target.id, userId);

      // Gửi vào room riêng của cả hai người để mọi tab cập nhật số chưa đọc và trạng thái Seen.
      if (messageIds.length > 0) {
        this.emitToParticipants(conversation, 'messagesUnread', {
          conversationId,
          userId,
          messageIds,
          mentionCount,
        });
      }

      return { status: 'ok', messageIds };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Đánh dấu chưa đọc thất bại');
    }
  }

  private emitToParticipants(
    conversation: Conversation,
    event: string,
    payload: unknown,
  ) {
    const rooms = conversation.participants.map((participant) =>
      getUserRoom(participant.id),
    );

    // Không truyền mảng rỗng cho .to(): Socket.IO sẽ gửi cho TẤT CẢ.
    if (rooms.length === 0) {
      return;
    }

    this.server.to(rooms).emit(event, payload);
  }
}
