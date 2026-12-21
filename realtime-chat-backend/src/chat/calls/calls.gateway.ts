import { Logger, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';

import { ConversationsService } from '../../conversations/conversations.service';
import { ConversationType } from '../../conversations/entities/conversation.entity';
import { ModerationService } from '../../moderation/moderation.service';
import { Call, CallEndReason, CallsService } from './calls.service';
import {
  getUserId,
  getUserRoom,
  toErrorResponse,
  unauthorized,
} from '../chat.helpers';
import type {
  CallAcceptPayload,
  CallEndPayload,
  CallInvitePayload,
  CallSignalPayload,
  ChatServer,
  ChatSocket,
} from '../chat.types';
import { PresenceService } from '../presence.service';

@WebSocketGateway({
  cors: { origin: '*' },
})
export class CallsGateway implements OnModuleInit {
  @WebSocketServer()
  server!: ChatServer;

  private readonly logger = new Logger(CallsGateway.name);

  constructor(
    private readonly callsService: CallsService,
    private readonly conversationsService: ConversationsService,
    private readonly moderationService: ModerationService,
    private readonly presenceService: PresenceService,
  ) {}

  onModuleInit() {
    // Gateway chat báo qua PresenceService, nên không cần biết gì về cuộc gọi.
    this.presenceService.onDisconnected(({ socketId, userId, isOnline }) => {
      const droppedCalls = this.callsService.endBySocket(
        socketId,
        userId,
        isOnline,
      );
      for (const call of droppedCalls) {
        this.emitCallEnded(call, 'disconnected');
      }
    });
  }

  @SubscribeMessage('callInvite')
  async handleCallInvite(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: CallInvitePayload,
  ) {
    const callerId = getUserId(client);
    if (!callerId) {
      return unauthorized();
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

      this.server.to(getUserRoom(callee.id)).emit('incomingCall', {
        callId: call.id,
        conversationId: conversation.id,
        video,
        caller: { id: caller.id, name: caller.name, avatar: caller.avatar },
      });

      return { status: 'ringing', callId: call.id };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Bắt đầu cuộc gọi thất bại');
    }
  }

  @SubscribeMessage('callAccept')
  handleCallAccept(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: CallAcceptPayload,
  ) {
    const userId = getUserId(client);
    if (!userId) {
      return unauthorized();
    }

    try {
      const call = this.callsService.accept(payload?.callId, userId, client.id);

      this.server.to(call.callerSocketId).emit('callAccepted', {
        callId: call.id,
      });
      // Các tab khác của người nhận đang đổ chuông thì tắt đi.
      client.to(getUserRoom(userId)).emit('callAnsweredElsewhere', {
        callId: call.id,
      });

      return { status: 'ok' };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Nghe máy thất bại');
    }
  }

  // Cùng một sự kiện cho huỷ (người gọi), từ chối (người nhận) và cúp máy; server tự suy ra lý do.
  @SubscribeMessage('callEnd')
  handleCallEnd(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: CallEndPayload,
  ) {
    const userId = getUserId(client);
    if (!userId) {
      return unauthorized();
    }

    try {
      const { call, reason } = this.callsService.end(payload?.callId, userId);
      this.emitCallEnded(call, reason);

      return { status: 'ok' };
    } catch (error) {
      return toErrorResponse(this.logger, error, 'Kết thúc cuộc gọi thất bại');
    }
  }

  @SubscribeMessage('callSignal')
  handleCallSignal(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() payload: CallSignalPayload,
  ) {
    const userId = getUserId(client);
    if (!userId) {
      return unauthorized();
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
      return toErrorResponse(
        this.logger,
        error,
        'Chuyển tiếp tín hiệu cuộc gọi thất bại',
      );
    }
  }

  // Gửi vào room của cả hai người để mọi tab đều tắt giao diện cuộc gọi.
  private emitCallEnded(call: Call, reason: CallEndReason) {
    this.server
      .to([getUserRoom(call.callerId), getUserRoom(call.calleeId)])
      .emit('callEnded', { callId: call.id, reason });
  }
}
