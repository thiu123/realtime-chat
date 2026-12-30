import type { DefaultEventsMap, Server, Socket } from 'socket.io';

import { MessageType } from '../messages/entities/message.entity';

// Payload WebSocket không qua ValidationPipe; cố ý không có userId, danh tính luôn lấy từ JWT.
export interface JoinConversationPayload {
  conversationId: string;
}

export interface SendMessagePayload {
  conversationId: string;
  content?: string;
  type?: MessageType;
  replyToId?: string;
  threadId?: string;
  imageUrl?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
}

export interface UpdateMessagePayload {
  messageId: string;
  content: string;
}

export interface DeleteMessagePayload {
  messageId: string;
}

export interface ToggleReactionPayload {
  messageId: string;
  emoji: string;
}

export interface PinMessagePayload {
  messageId: string;
  pinned: boolean;
}

export interface MarkAsUnreadPayload {
  messageId: string;
}

export interface TypingPayload {
  conversationId: string;
  isTyping: boolean;
}

export interface MarkAsReadPayload {
  conversationId: string;
}

export interface CallInvitePayload {
  conversationId: string;
  video?: boolean;
}

export interface CallAcceptPayload {
  callId: string;
}

export interface CallEndPayload {
  callId: string;
}

// `data` là SDP hoặc ICE candidate; server chỉ chuyển tiếp, không đọc.
export interface CallSignalPayload {
  callId: string;
  data: unknown;
}

export interface ChatSocketData {
  userId?: string;
}

export type ChatSocket = Socket<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  ChatSocketData
>;

export type ChatServer = Server<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  ChatSocketData
>;
