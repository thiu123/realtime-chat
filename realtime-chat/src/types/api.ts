/**
 * Kiểu dữ liệu ĐÚNG NHƯ backend trả về: chính là các entity của NestJS, không đổi tên field
 * (id nằm ở `id`, cột trống là `null`). Trước khi đưa lên UI, các kiểu này được đổi sang
 * kiểu trong `types/chat.ts` bằng `toUIConversation` / `toUIMessage` trong `lib/chat-mappers.ts`.
 */

/** Loại tin nhắn backend hỗ trợ. */
export type MessageType = "text" | "emoji" | "image" | "file";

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

/**
 * Người gửi đi kèm tin nhắn. Kết quả tìm kiếm chỉ có `id` và `name`, các tin khác thì đủ ApiUser,
 * nên các field còn lại là tuỳ chọn.
 */
export type ApiMessageSender = Pick<ApiUser, "id" | "name"> & Partial<ApiUser>;

/** Một dòng "người này đã đọc tin nhắn này" (bảng message_reads). */
export interface ApiMessageRead {
  userId: string;
}

/** Một dòng "người này đã thả emoji này vào tin nhắn này" (bảng message_reactions). */
export interface ApiMessageReaction {
  messageId: string;
  userId: string;
  emoji: string;
  createdAt: string;
}

export interface ApiMessage {
  id: string;
  conversationId: string;
  senderId: string;
  /** Thông tin người gửi, chỉ có khi backend nạp kèm quan hệ. */
  sender?: ApiMessageSender;
  content: string;
  type: MessageType;
  /**
   * Ảnh, chỉ có khi type = "image". Tin cũ là chuỗi base64 ("data:image/..."), tin mới là đường dẫn
   * trên server ("/api/uploads/<uuid>.png"); `lib/files.resolveFileUrl` lo việc đổi sang URL dùng được.
   */
  imageUrl?: string | null;
  /** File đính kèm, chỉ có khi type = "file". Luôn là đường dẫn dạng "/api/uploads/<uuid>.<đuôi>". */
  fileUrl?: string | null;
  /** Tên gốc của file lúc người gửi chọn. */
  fileName?: string | null;
  /** Dung lượng file, đơn vị byte. */
  fileSize?: number | null;
  /** Lúc tin được ghim; null là chưa ghim. */
  pinnedAt?: string | null;
  pinnedById?: string | null;
  /** Những người đã đọc tin nhắn này, chỉ có khi backend nạp kèm quan hệ. */
  reads?: ApiMessageRead[];
  /** Các emoji đã được thả vào tin nhắn, chỉ có khi backend nạp kèm quan hệ. */
  reactions?: ApiMessageReaction[];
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

/**
 * Kết quả của POST /auth/login, /auth/signup, /auth/refresh và PATCH /auth/password.
 * Access token sống ngắn (15 phút); refresh token sống lâu (30 ngày), dùng một lần rồi bị xoay.
 */
export interface AuthResponse {
  access_token: string;
  refresh_token: string;
  user: AuthUser;
}

/** Kết quả của POST /uploads. */
export interface ApiUploadResult {
  /** Đường dẫn tương đối trên server, ví dụ "/api/uploads/<uuid>.pdf". */
  url: string;
  /** Tên gốc của file (UTF-8). */
  name: string;
  /** Dung lượng, đơn vị byte. */
  size: number;
  mimeType: string;
  isImage: boolean;
}

/** Kết quả của GET /messages/search: mới nhất lên đầu. */
export interface ApiMessageSearchResult {
  messages: ApiMessage[];
}

/** Một tin đã lưu để xem sau (bảng bookmarks), riêng tư từng người. */
export interface ApiBookmark {
  messageId: string;
  createdAt: string;
  message: ApiMessage;
}

/** Lý do báo cáo một người dùng. */
export type ReportReason = "spam" | "harassment" | "inappropriate" | "other";
