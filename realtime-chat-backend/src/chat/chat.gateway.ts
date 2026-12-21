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
import { UsersService } from '../users/users.service';
import type {
  CallAcceptPayload,
  CallEndPayload,
  CallInvitePayload,
  CallSignalPayload,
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
import { Call, CallEndReason, CallsService } from './calls.service';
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
    private readonly callsService: CallsService,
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
      const rooms = userIds.map((userId) => this.getUserRoom(userId));
      if (rooms.length === 0) {
        return;
      }

      this.server.to(rooms).emit('conversationRemoved', { conversationId });
      // Rời luôn room của đoạn chat để socket không còn nhận tin của channel này.
      this.server.in(rooms).socketsLeave(conversationId);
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
    const userId = this.getUserId(client);
    if (!userId) {
      client.disconnect(true);

      return;
    }

    this.logger.log(`Socket kết nối: ${client.id} (user ${userId})`);

    await client.join(this.getUserRoom(userId));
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

    const droppedCalls = this.callsService.endBySocket(
      client.id,
      result.userId,
      result.isOnline,
    );
    for (const call of droppedCalls) {
      this.emitCallEnded(call, 'disconnected');
    }
  }

  @SubscribeMessage('updateStatus')
  async handleUpdateStatus(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: UpdateStatusDto,
  ) {
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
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
      return this.toErrorResponse(error, 'Đổi trạng thái thất bại');
    }
  }

  @SubscribeMessage('joinConversation')
  async handleJoinConversation(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: JoinConversationPayload,
  ) {
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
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
    const senderId = this.getUserId(client);
    if (!senderId) {
      return this.unauthorized();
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
        if (await this.moderationService.isBlockedBetween(senderId, other.id)) {
          return {
            status: 'error',
            message: 'Không thể gửi tin nhắn cho người này',
          };
        }
      }

      const message = await this.messagesService.create(senderId, payload);

      await this.conversationsService.updateLastMessage(
        payload.conversationId,
        message.id,
      );

      this.emitToParticipants(conversation, 'newMessage', message);

      return { status: 'sent', message };
    } catch (error) {
      return this.toErrorResponse(error, 'Gửi tin nhắn thất bại');
    }
  }

  @SubscribeMessage('updateMessage')
  async handleUpdateMessage(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: UpdateMessagePayload,
  ) {
    const senderId = this.getUserId(client);
    if (!senderId) {
      return this.unauthorized();
    }

    try {
      const message = await this.messagesService.update(
        payload.messageId,
        senderId,
        payload.content,
      );

      // Phòng lấy từ chính tin nhắn, không lấy từ payload.
      this.server.to(message.conversationId).emit('messageUpdated', message);

      return { status: 'updated', message };
    } catch (error) {
      return this.toErrorResponse(error, 'Sửa tin nhắn thất bại');
    }
  }

  @SubscribeMessage('deleteMessage')
  async handleDeleteMessage(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: DeleteMessagePayload,
  ) {
    const senderId = this.getUserId(client);
    if (!senderId) {
      return this.unauthorized();
    }

    try {
      const { conversationId } = await this.messagesService.remove(
        payload.messageId,
        senderId,
      );

      this.server.to(conversationId).emit('messageDeleted', {
        messageId: payload.messageId,
      });

      return { status: 'deleted', messageId: payload.messageId };
    } catch (error) {
      return this.toErrorResponse(error, 'Xoá tin nhắn thất bại');
    }
  }

  @SubscribeMessage('toggleReaction')
  async handleToggleReaction(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: ToggleReactionPayload,
  ) {
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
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
      return this.toErrorResponse(error, 'Thả emoji thất bại');
    }
  }

  @SubscribeMessage('pinMessage')
  async handlePinMessage(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: PinMessagePayload,
  ) {
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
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
      return this.toErrorResponse(error, 'Ghim tin nhắn thất bại');
    }
  }

  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: TypingPayload,
  ) {
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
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
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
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
      return this.toErrorResponse(error, 'Đánh dấu đã đọc thất bại');
    }
  }

  @SubscribeMessage('markAsUnread')
  async handleMarkAsUnread(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: MarkAsUnreadPayload,
  ) {
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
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

      const { conversationId, messageIds } =
        await this.messagesService.markAsUnreadFrom(target.id, userId);

      // Gửi vào room riêng của cả hai người để mọi tab cập nhật số chưa đọc và trạng thái Seen.
      if (messageIds.length > 0) {
        this.emitToParticipants(conversation, 'messagesUnread', {
          conversationId,
          userId,
          messageIds,
        });
      }

      return { status: 'ok', messageIds };
    } catch (error) {
      return this.toErrorResponse(error, 'Đánh dấu chưa đọc thất bại');
    }
  }

  @SubscribeMessage('callInvite')
  async handleCallInvite(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: CallInvitePayload,
  ) {
    const callerId = this.getUserId(client);
    if (!callerId) {
      return this.unauthorized();
    }

    try {
      const conversation = await this.conversationsService.findByIdForUser(
        payload?.conversationId,
        callerId,
      );
      if (!conversation) {
        return {
          status: 'error',
          message: 'Không có quyền gọi ở đoạn chat này',
        };
      }
      if (conversation.type !== ConversationType.DIRECT) {
        return { status: 'error', message: 'Chỉ gọi được trong chat 1-1' };
      }

      const callee = conversation.participants.find(
        (participant) => participant.id !== callerId,
      );
      const caller = conversation.participants.find(
        (participant) => participant.id === callerId,
      );
      if (!callee || !caller) {
        return {
          status: 'error',
          message: 'Không tìm thấy người nhận cuộc gọi',
        };
      }

      if (await this.moderationService.isBlockedBetween(callerId, callee.id)) {
        return { status: 'error', message: 'Không thể gọi cho người này' };
      }
      if (!this.presenceService.isOnline(callee.id)) {
        return { status: 'error', message: 'Người này đang offline' };
      }

      const video = payload.video === true;
      const call = this.callsService.start(
        {
          conversationId: conversation.id,
          callerId,
          calleeId: callee.id,
          video,
          callerSocketId: client.id,
        },
        (expired) => this.emitCallEnded(expired, 'missed'),
      );

      this.server.to(this.getUserRoom(callee.id)).emit('incomingCall', {
        callId: call.id,
        conversationId: conversation.id,
        video,
        caller: { id: caller.id, name: caller.name, avatar: caller.avatar },
      });

      return { status: 'ringing', callId: call.id };
    } catch (error) {
      return this.toErrorResponse(error, 'Bắt đầu cuộc gọi thất bại');
    }
  }

  @SubscribeMessage('callAccept')
  handleCallAccept(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: CallAcceptPayload,
  ) {
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
    }

    try {
      const call = this.callsService.accept(payload?.callId, userId, client.id);

      this.server.to(call.callerSocketId).emit('callAccepted', {
        callId: call.id,
      });
      // Các tab khác của người nhận đang đổ chuông thì tắt đi.
      client.to(this.getUserRoom(userId)).emit('callAnsweredElsewhere', {
        callId: call.id,
      });

      return { status: 'ok' };
    } catch (error) {
      return this.toErrorResponse(error, 'Nghe máy thất bại');
    }
  }

  // Cùng một sự kiện cho huỷ (người gọi), từ chối (người nhận) và cúp máy; server tự suy ra lý do.
  @SubscribeMessage('callEnd')
  handleCallEnd(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: CallEndPayload,
  ) {
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
    }

    try {
      const { call, reason } = this.callsService.end(payload?.callId, userId);
      this.emitCallEnded(call, reason);

      return { status: 'ok' };
    } catch (error) {
      return this.toErrorResponse(error, 'Kết thúc cuộc gọi thất bại');
    }
  }

  @SubscribeMessage('callSignal')
  handleCallSignal(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: CallSignalPayload,
  ) {
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
    }

    try {
      if (typeof payload?.data !== 'object' || payload.data === null) {
        return { status: 'error', message: 'Dữ liệu cuộc gọi không hợp lệ' };
      }

      const targetSocketId = this.callsService.getRelayTarget(
        payload.callId,
        userId,
        client.id,
      );
      this.server.to(targetSocketId).emit('callSignal', {
        callId: payload.callId,
        data: payload.data,
      });

      return { status: 'ok' };
    } catch (error) {
      return this.toErrorResponse(
        error,
        'Chuyển tiếp tín hiệu cuộc gọi thất bại',
      );
    }
  }

  // Gửi vào room của cả hai người để mọi tab đều tắt giao diện cuộc gọi.
  private emitCallEnded(call: Call, reason: CallEndReason) {
    this.server
      .to([this.getUserRoom(call.callerId), this.getUserRoom(call.calleeId)])
      .emit('callEnded', { callId: call.id, reason });
  }

  private getUserId(client: ChatSocket): string | null {
    const userId = client.data?.userId;

    return typeof userId === 'string' && userId.length > 0 ? userId : null;
  }

  private unauthorized() {
    return { status: 'error', message: 'Chưa xác thực' };
  }

  private getUserRoom(userId: string) {
    return `user:${userId}`;
  }

  private emitToParticipants(
    conversation: Conversation,
    event: string,
    payload: unknown,
  ) {
    const rooms = conversation.participants.map((participant) =>
      this.getUserRoom(participant.id),
    );

    // Không truyền mảng rỗng cho .to(): Socket.IO sẽ gửi cho TẤT CẢ.
    if (rooms.length === 0) {
      return;
    }

    this.server.to(rooms).emit(event, payload);
  }

  private toErrorResponse(error: unknown, context: string) {
    const message = error instanceof Error ? error.message : 'Đã có lỗi xảy ra';
    this.logger.error(`${context}: ${message}`);

    return { status: 'error', message };
  }
}
