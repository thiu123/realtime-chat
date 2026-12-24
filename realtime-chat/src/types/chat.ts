import type { ConversationKind, MessageType } from "./api";

export interface User {
  id: string;
  name: string;
  avatar: string;
  online?: boolean;
  statusEmoji?: string;
  statusText?: string;
}

export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

export interface Message {
  id: string;
  senderId: string;
  content?: string;
  timestamp: string;
  type: MessageType;
  imageUrl?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  pinnedAt?: string;
  editedAt?: string;
  replyToId?: string;
  // Không có khi tin gốc đã bị xoá (replyToId vẫn còn).
  replyTo?: MessageSnippet;
  readBy: string[];
  read: boolean;
  reactions: MessageReaction[];
  mentionedUserIds: string[];
}

export interface MessageSnippet {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  content: string;
  type: MessageType;
  fileName?: string;
  timestamp: string;
  pinnedAt?: string;
}

export interface SavedItem {
  messageId: string;
  savedAt: string;
  message: MessageSnippet;
}

export interface Conversation {
  id: string;
  type: ConversationKind;
  /** Chat 1-1: tên người kia. Channel: tên channel (không có dấu #). */
  name: string;
  description: string;
  isPrivate: boolean;
  createdById: string | null;
  /** Id các quản trị viên channel (người tạo mặc định là admin). */
  adminIds: string[];
  /** Người còn lại của chat 1-1. Channel thì không có. */
  user?: User;
  /** Tất cả thành viên, kể cả mình. */
  members: User[];
  lastMessage: string;
  timestamp: string;
  unreadCount: number;
  unreadMentionCount: number;
}

export interface MessageListItem {
  message: Message;
  compact: boolean;
  status?: "sent" | "seen";
}

export interface MessageDateGroup {
  label: string;
  items: MessageListItem[];
}
