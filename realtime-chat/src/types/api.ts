/**
 * Kiểu dữ liệu ĐÚNG NHƯ backend trả về: chính là các entity của NestJS, không đổi tên field
 * (id nằm ở `id`, cột trống là `null`). Trước khi đưa lên UI, các kiểu này được đổi sang
 * kiểu trong `types/chat.ts` bằng `toUIConversation` / `toUIMessage` trong `lib/chat-mappers.ts`.
 */

/** Loại tin nhắn backend hỗ trợ. */
export type MessageType = "text" | "emoji" | "image";

export interface ApiUser {
  id: string;
  name: string;
  email: string;
  avatar?: string | null;
  /** Trạng thái cá nhân: emoji + dòng chữ. null hoặc chuỗi rỗng nghĩa là chưa đặt. */
  statusEmoji?: string | null;
  statusText?: string | null;
  /** Do client tự gắn thêm dựa trên sự kiện presence, backend không trả về. */
  online?: boolean;
}

/** Một dòng "người này đã đọc tin nhắn này" (bảng message_reads). */
export interface ApiMessageRead {
  userId: string;
}

export interface ApiMessage {
  id: string;
  conversationId: string;
  senderId: string;
  /** Thông tin người gửi, chỉ có khi backend nạp kèm quan hệ. */
  sender?: ApiUser;
  content: string;
  type: MessageType;
  /** Ảnh dạng base64, chỉ có khi type = "image". */
  imageUrl?: string | null;
  /** Những người đã đọc tin nhắn này, chỉ có khi backend nạp kèm quan hệ. */
  reads?: ApiMessageRead[];
  createdAt: string;
  updatedAt: string;
}

/** Một trang tin nhắn (cũ -> mới) kèm cờ cho biết phía trước còn tin cũ hơn không. */
export interface ApiMessagePage {
  messages: ApiMessage[];
  hasMore: boolean;
}

export interface ApiConversation {
  id: string;
  participants: ApiUser[];
  lastMessage?: ApiMessage | null;
  lastMessageAt?: string | null;
  unreadCount?: number;
  createdAt: string;
  updatedAt: string;
}

/** Người đang đăng nhập (do AuthService dựng riêng, không có createdAt/updatedAt). */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  statusEmoji?: string;
  statusText?: string;
}

/** Kết quả của POST /auth/login và POST /auth/signup. */
export interface AuthResponse {
  access_token: string;
  user: AuthUser;
}
