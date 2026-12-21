import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';

export const CALL_RING_TIMEOUT_MS = 30_000;

export type CallEndReason =
  | 'cancelled'
  | 'rejected'
  | 'hangup'
  | 'missed'
  | 'disconnected';

export interface Call {
  id: string;
  conversationId: string;
  callerId: string;
  calleeId: string;
  video: boolean;
  status: 'ringing' | 'active';
  callerSocketId: string;
  // Chỉ có sau khi người nhận bấm nghe: signaling được gửi thẳng tới đúng tab đó.
  calleeSocketId: string | null;
  ringTimer: NodeJS.Timeout | null;
}

interface StartCallInput {
  conversationId: string;
  callerId: string;
  calleeId: string;
  video: boolean;
  callerSocketId: string;
}

// Lưu trong RAM như PresenceService: chạy nhiều server thì phải chuyển sang Redis.
@Injectable()
export class CallsService {
  private readonly calls = new Map<string, Call>();

  start(input: StartCallInput, onRingTimeout: (call: Call) => void) {
    if (this.findByUser(input.callerId)) {
      throw new BadRequestException('Bạn đang trong một cuộc gọi khác');
    }
    if (this.findByUser(input.calleeId)) {
      throw new BadRequestException('Người này đang bận');
    }

    const call: Call = {
      id: randomUUID(),
      ...input,
      status: 'ringing',
      calleeSocketId: null,
      ringTimer: null,
    };

    call.ringTimer = setTimeout(() => {
      if (this.calls.delete(call.id)) {
        onRingTimeout(call);
      }
    }, CALL_RING_TIMEOUT_MS);

    this.calls.set(call.id, call);

    return call;
  }

  accept(callId: string, userId: string, socketId: string) {
    const call = this.getForUser(callId, userId);

    if (call.calleeId !== userId) {
      throw new ForbiddenException('Chỉ người được gọi mới nghe máy được');
    }
    if (call.status !== 'ringing') {
      throw new BadRequestException('Cuộc gọi đã được nhận');
    }

    this.clearTimer(call);
    call.status = 'active';
    call.calleeSocketId = socketId;

    return call;
  }

  end(callId: string, userId: string) {
    const call = this.getForUser(callId, userId);

    this.remove(call);

    const reason: CallEndReason =
      call.status === 'active'
        ? 'hangup'
        : call.callerId === userId
          ? 'cancelled'
          : 'rejected';

    return { call, reason };
  }

  // Đang đổ chuông thì chỉ tab đã gọi / tab nghe máy mới "thuộc" cuộc gọi, nên đóng tab khác không làm rớt cuộc gọi.
  endBySocket(socketId: string, userId: string, userIsStillOnline: boolean) {
    const ended: Call[] = [];

    for (const call of this.calls.values()) {
      const isThisTab =
        call.callerSocketId === socketId || call.calleeSocketId === socketId;
      const calleeGone =
        call.status === 'ringing' &&
        call.calleeId === userId &&
        !userIsStillOnline;

      if (isThisTab || calleeGone) {
        this.remove(call);
        ended.push(call);
      }
    }

    return ended;
  }

  // Trả về peer socket nếu `socketId` đúng là tab đang tham gia cuộc gọi đang diễn ra.
  getRelayTarget(callId: string, userId: string, socketId: string) {
    const call = this.getForUser(callId, userId);

    if (call.status !== 'active' || !call.calleeSocketId) {
      throw new BadRequestException('Cuộc gọi chưa bắt đầu');
    }

    if (call.callerSocketId === socketId) return call.calleeSocketId;
    if (call.calleeSocketId === socketId) return call.callerSocketId;

    throw new ForbiddenException('Tab này không tham gia cuộc gọi');
  }

  findByUser(userId: string) {
    for (const call of this.calls.values()) {
      if (call.callerId === userId || call.calleeId === userId) return call;
    }

    return undefined;
  }

  private getForUser(callId: string, userId: string) {
    const call = isUUID(callId) ? this.calls.get(callId) : undefined;

    if (!call) {
      throw new NotFoundException('Cuộc gọi không còn tồn tại');
    }
    if (call.callerId !== userId && call.calleeId !== userId) {
      throw new ForbiddenException('Bạn không thuộc cuộc gọi này');
    }

    return call;
  }

  private remove(call: Call) {
    this.clearTimer(call);
    this.calls.delete(call.id);
  }

  private clearTimer(call: Call) {
    if (call.ringTimer) {
      clearTimeout(call.ringTimer);
      call.ringTimer = null;
    }
  }
}
