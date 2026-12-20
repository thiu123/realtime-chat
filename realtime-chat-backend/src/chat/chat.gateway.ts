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

import { ConversationsService } from '../conversations/conversations.service';
import { Conversation } from '../conversations/entities/conversation.entity';
import { MessagesService } from '../messages/messages.service';
import { ModerationService } from '../moderation/moderation.service';
import { UpdateStatusDto } from '../users/dto/update-status.dto';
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
import { PresenceService } from './presence.service';
import { WsAuthService } from './ws-auth.service';

/**
 * Gateway = "controller" của WebSocket.
 *
 * Hai khái niệm quan trọng của Socket.IO được dùng ở đây:
 * - socket: một kết nối của một tab trình duyệt.
 * - room: một cái tên để gom nhiều socket lại, gửi một lần là cả nhóm cùng nhận.
 *
 * Trong file này có 2 loại room:
 * - room theo cuộc trò chuyện (tên = conversationId): những ai đang MỞ đoạn chat đó.
 * - room theo user (tên = "user:<userId>"): tất cả tab của một người, kể cả khi họ
 *   đang xem đoạn chat khác -> dùng để báo có tin nhắn mới ngoài sidebar.
 *
 * XÁC THỰC: token được kiểm tra MỘT lần ở middleware lúc handshake, sau đó
 * userId nằm trong `client.data.userId`. Mọi handler đều lấy danh tính từ đó,
 * KHÔNG BAO GIỜ từ payload - client gửi gì lên cũng chỉ là dữ liệu.
 */
@WebSocketGateway({
  cors: { origin: '*' }, // khi deploy nên ghi rõ domain của frontend
})
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  /** Server của Socket.IO, dùng để gửi sự kiện cho client. */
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
  ) {}

  // --------------------------------------------------------------------------
  // Kết nối / ngắt kết nối
  // --------------------------------------------------------------------------

  /**
   * Cửa duy nhất để vào hệ thống realtime.
   *
   * Đặt ở middleware chứ không ở handleConnection vì middleware chạy TRƯỚC khi
   * kết nối được thiết lập: token sai thì client không bao giờ "connect" được,
   * và không có khe thời gian nào để gửi sự kiện khi chưa xác thực xong.
   */
  afterInit(server: ChatServer) {
    server.use((socket, next) => {
      this.wsAuthService
        .authenticate(socket)
        .then((userId) => {
          if (!userId) {
            // Client nhận lỗi này ở sự kiện 'connect_error' và KHÔNG tự thử lại.
            next(new Error('Token không hợp lệ hoặc đã hết hạn'));

            return;
          }

          // Từ đây trở đi mọi handler đều đọc danh tính ở chỗ này.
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
      // Middleware đã chặn hết rồi; nhánh này chỉ để chắc chắn.
      client.disconnect(true);

      return;
    }

    this.logger.log(`Socket kết nối: ${client.id} (user ${userId})`);

    // Vào room riêng của user để nhận tin nhắn mới kể cả khi đang xem đoạn chat khác.
    await client.join(this.getUserRoom(userId));
    this.presenceService.addSocket(userId, client.id);

    // Báo cho tất cả mọi người biết user này vừa online...
    this.server.emit('presence:update', { userId, online: true });

    // ...và gửi riêng cho người vừa vào danh sách những ai đang online.
    // Socket nối lại sau khi rớt mạng cũng đi qua đây, nên client luôn có danh
    // sách mới mà không cần hỏi lại.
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

    // Báo cho mọi người: user vừa đóng một tab.
    // online = false khi người đó đã đóng hết tab.
    this.server.emit('presence:update', {
      userId: result.userId,
      online: result.isOnline,
    });
  }

  // --------------------------------------------------------------------------
  // Trạng thái cá nhân
  // --------------------------------------------------------------------------

  /**
   * Đổi trạng thái cá nhân (emoji + dòng chữ) rồi báo cho mọi người đang online,
   * giống cách báo online/offline ở trên. userId luôn lấy từ token của socket.
   */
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

  // --------------------------------------------------------------------------
  // Tin nhắn
  // --------------------------------------------------------------------------

  /** Vào room của một cuộc trò chuyện khi người dùng mở đoạn chat. */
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

    // Không kiểm tra thì ai cũng vào được phòng của người khác và đọc lén
    // toàn bộ tin nhắn realtime của họ.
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

  /** Gửi tin nhắn mới. */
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
      // 1. Chỉ thành viên của cuộc trò chuyện mới được gửi vào đó.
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

      // 2. Đã chặn nhau (bên nào chặn cũng vậy) thì không gửi được. Cuộc trò chuyện là 1-1
      // nên "người kia" là thành viên còn lại; không dùng id từ payload.
      const otherParticipants = conversation.participants.filter(
        (participant) => participant.id !== senderId,
      );
      for (const other of otherParticipants) {
        if (await this.moderationService.isBlockedBetween(senderId, other.id)) {
          return {
            status: 'error',
            message: 'Không thể gửi tin nhắn cho người này',
          };
        }
      }

      // 3. Lưu tin nhắn vào database; người gửi lấy từ token, không từ payload.
      const message = await this.messagesService.create(senderId, payload);

      // 4. Cập nhật "tin nhắn cuối" để danh sách chat sắp xếp lại đúng thứ tự.
      await this.conversationsService.updateLastMessage(
        payload.conversationId,
        message.id,
      );

      // 5. Gửi cho cả hai người, kể cả người đang xem đoạn chat khác.
      this.emitToParticipants(conversation, 'newMessage', message);

      return { status: 'sent', message };
    } catch (error) {
      return this.toErrorResponse(error, 'Gửi tin nhắn thất bại');
    }
  }

  /** Sửa nội dung tin nhắn. */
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
      // MessagesService.update tự từ chối nếu tin nhắn không phải của senderId.
      const message = await this.messagesService.update(
        payload.messageId,
        senderId,
        payload.content,
      );

      // Phòng để gửi lấy từ chính tin nhắn, không lấy từ payload: nếu không,
      // client có thể phát sự kiện vào phòng bất kỳ.
      this.server.to(message.conversationId).emit('messageUpdated', message);

      return { status: 'updated', message };
    } catch (error) {
      return this.toErrorResponse(error, 'Sửa tin nhắn thất bại');
    }
  }

  /** Xoá tin nhắn. */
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
      // remove() trả về conversationId của tin nhắn vừa xoá (nguồn đáng tin).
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

  /** Thả emoji vào tin nhắn, hoặc gỡ nếu đã thả rồi. */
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
      // findOne tự ném 404 nếu id không phải UUID hoặc tin nhắn không tồn tại.
      const message = await this.messagesService.findOne(payload?.messageId);

      // Chỉ thành viên của cuộc trò chuyện mới được thả emoji. Cuộc trò chuyện lấy từ chính
      // tin nhắn (nguồn đáng tin), không lấy từ payload.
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

  /** Ghim hoặc bỏ ghim một tin nhắn. */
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
      // findOne tự ném 404 nếu id không phải UUID hoặc tin nhắn không tồn tại.
      const target = await this.messagesService.findOne(payload?.messageId);

      // Cuộc trò chuyện lấy từ chính tin nhắn (nguồn đáng tin), không lấy từ payload.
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

      // Payload WebSocket không qua ValidationPipe: chỉ `true` mới là ghim, còn lại là bỏ ghim.
      const message = await this.messagesService.setPinned(
        target.id,
        userId,
        payload.pinned === true,
      );

      // Dùng lại sự kiện sửa tin: client chỉ việc thay tin cũ bằng bản mới có `pinnedAt`.
      this.server.to(message.conversationId).emit('messageUpdated', message);

      return { status: 'ok', message };
    } catch (error) {
      return this.toErrorResponse(error, 'Ghim tin nhắn thất bại');
    }
  }

  /** Báo đang gõ / ngừng gõ. */
  @SubscribeMessage('typing')
  handleTyping(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: TypingPayload,
  ) {
    const userId = this.getUserId(client);
    if (!userId) {
      return this.unauthorized();
    }

    // Sự kiện này bắn theo từng phím gõ nên không truy vấn database: chỉ cần
    // socket đang ở trong phòng là đủ, mà muốn vào phòng thì đã phải qua
    // kiểm tra thành viên ở joinConversation rồi.
    if (!payload?.conversationId || !client.rooms.has(payload.conversationId)) {
      return { status: 'error', message: 'Chưa vào cuộc trò chuyện này' };
    }

    // client.to(...) gửi cho những người KHÁC trong phòng, không gửi lại cho chính mình.
    client.to(payload.conversationId).emit('userTyping', {
      conversationId: payload.conversationId,
      userId,
      isTyping: payload.isTyping,
    });

    return { status: 'ok' };
  }

  /** Đánh dấu đã đọc toàn bộ tin nhắn trong một cuộc trò chuyện. */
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

      // Không có tin nào mới được đọc thì khỏi phát sự kiện cho người khác.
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

  /** Đánh dấu chưa đọc từ một tin của người khác trở đi. */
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

      // Báo cho mọi tab của cả hai người (room riêng của từng user), không chỉ những ai đang
      // mở đoạn chat: tab khác của mình cần tăng số chưa đọc, người gửi cần đổi "Seen" về "Sent".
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

  // --------------------------------------------------------------------------
  // Các hàm dùng chung
  // --------------------------------------------------------------------------

  /** Danh tính của socket, do handleConnection đặt sau khi xác thực JWT. */
  private getUserId(client: ChatSocket): string | null {
    const userId = client.data?.userId;

    return typeof userId === 'string' && userId.length > 0 ? userId : null;
  }

  /** Trả lời chung cho socket chưa xác thực (về lý thuyết không xảy ra). */
  private unauthorized() {
    return { status: 'error', message: 'Chưa xác thực' };
  }

  /** Tên room riêng của một user (gom mọi tab của người đó). */
  private getUserRoom(userId: string) {
    return `user:${userId}`;
  }

  /**
   * Gửi sự kiện tới TẤT CẢ thành viên của cuộc trò chuyện, kể cả người đang
   * không mở đoạn chat đó (nhờ room riêng của từng user).
   */
  private emitToParticipants(
    conversation: Conversation,
    event: string,
    payload: unknown,
  ) {
    const rooms = conversation.participants.map((participant) =>
      this.getUserRoom(participant.id),
    );

    // Không được truyền mảng rỗng cho .to(), vì khi đó Socket.IO gửi cho TẤT CẢ.
    if (rooms.length === 0) {
      return;
    }

    this.server.to(rooms).emit(event, payload);
  }

  /** Gom một chỗ: ghi log lỗi ở server và trả về thông báo gọn cho client. */
  private toErrorResponse(error: unknown, context: string) {
    const message = error instanceof Error ? error.message : 'Đã có lỗi xảy ra';
    this.logger.error(`${context}: ${message}`);

    return { status: 'error', message };
  }
}
