export type MessageType = "text" | "emoji" | "image" | "file";

export interface ApiUser {
  id: string;
  name: string;
  email: string;
  avatar?: string | null;
  statusEmoji?: string | null;
  statusText?: string | null;
  // Có giá trị khi người này đã xoá tài khoản (tên đã đổi thành "Deleted user").
  deletedAt?: string | null;
  // Client tự gắn từ sự kiện presence, backend không trả về.
  online?: boolean;
}

// Kết quả tìm kiếm chỉ có id và name nên các field còn lại tuỳ chọn.
export type ApiMessageSender = Pick<ApiUser, "id" | "name"> & Partial<ApiUser>;

export interface ApiMessageRead {
  userId: string;
}

export interface ApiMessageReaction {
  messageId: string;
  userId: string;
  emoji: string;
  createdAt: string;
}

export interface ThreadSummary {
  replyCount: number;
  lastReplyAt: string;
  // Người viết tin gốc và mọi người đã trả lời.
  userIds: string[];
}

export interface ApiMessage {
  id: string;
  conversationId: string;
  senderId: string;
  sender?: ApiMessageSender;
  content: string;
  type: MessageType;
  // Tin cũ là base64 ("data:image/..."), tin mới là đường dẫn "/api/uploads/..."; đổi bằng resolveFileUrl.
  imageUrl?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  pinnedAt?: string | null;
  pinnedById?: string | null;
  editedAt?: string | null;
  replyToId?: string | null;
  // null khi tin gốc đã bị xoá; chỉ có id, sender, type, content (đã cắt ngắn), fileName.
  replyTo?: ApiMessage | null;
  // Có giá trị khi đây là tin trả lời trong thread; tin ở khung chat chính là null.
  threadId?: string | null;
  // Ở tin trả lời, đây là tóm tắt của thread chứa nó.
  thread?: ThreadSummary | null;
  reads?: ApiMessageRead[];
  reactions?: ApiMessageReaction[];
  mentions?: { userId: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface ApiMessagePage {
  messages: ApiMessage[];
  hasMore: boolean;
}

export type ConversationKind = "direct" | "channel";

export interface ApiConversation {
  id: string;
  type: ConversationKind;
  name?: string | null;
  description?: string | null;
  isPrivate?: boolean;
  createdById?: string | null;
  adminIds?: string[];
  participants: ApiUser[];
  lastMessage?: ApiMessage | null;
  lastMessageAt?: string | null;
  unreadCount?: number;
  unreadMentionCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApiChannelSummary {
  id: string;
  name: string;
  description: string | null;
  memberCount: number;
  isMember: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  statusEmoji?: string;
  statusText?: string;
}

// Access token sống 15 phút; refresh token sống 30 ngày, dùng một lần rồi bị xoay.
export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: AuthUser;
}

export interface ApiUploadResult {
  url: string;
  name: string;
  size: number;
  mimeType: string;
  isImage: boolean;
}

export type CallEndReason =
  | "cancelled"
  | "rejected"
  | "hangup"
  | "missed"
  | "disconnected";

export interface ApiIncomingCall {
  callId: string;
  conversationId: string;
  video: boolean;
  caller: { id: string; name: string; avatar?: string | null };
}

// Server chỉ chuyển tiếp: SDP (offer / answer) hoặc một ICE candidate.
export type CallSignalData =
  | { type: "offer" | "answer"; sdp: string }
  | { candidate: RTCIceCandidateInit };

export interface ApiMessageSearchResult {
  messages: ApiMessage[];
  hasMore: boolean;
}

export interface ApiBookmark {
  messageId: string;
  createdAt: string;
  message: ApiMessage;
}

export type ReportReason = "spam" | "harassment" | "inappropriate" | "other";
