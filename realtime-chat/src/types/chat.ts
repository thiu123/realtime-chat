import type { MessageType } from "./api";

/**
 * Kiểu dữ liệu dùng cho phần giao diện.
 * Đơn giản hơn kiểu API: chỉ giữ những gì UI cần vẽ.
 */

export interface User {
  id: string;
  name: string;
  avatar: string;
  online?: boolean;
  /** Trạng thái cá nhân. Chuỗi rỗng hoặc không có nghĩa là chưa đặt. */
  statusEmoji?: string;
  statusText?: string;
}

/** Một loại emoji đã được thả vào tin nhắn, kèm danh sách người đã thả (theo thứ tự ai thả trước). */
export interface MessageReaction {
  emoji: string;
  userIds: string[];
}

export interface Message {
  id: string;
  senderId: string;
  content?: string;
  /** Chuỗi ISO, ví dụ "2026-09-13T10:37:14.137Z". */
  timestamp: string;
  type: MessageType;
  /** Ảnh (chỉ có khi type = "image"): URL đầy đủ hoặc chuỗi base64 của tin cũ. Đã qua `resolveFileUrl`. */
  imageUrl?: string;
  /** File đính kèm (chỉ có khi type = "file"). Đã qua `resolveFileUrl`, dùng thẳng làm href. */
  fileUrl?: string;
  fileName?: string;
  /** Dung lượng file, byte. */
  fileSize?: number;
  /** Lúc tin được ghim (chuỗi ISO); không có nghĩa là chưa ghim. */
  pinnedAt?: string;
  /** Id những người đã đọc, dùng để hiện dấu tích đôi. */
  readBy: string[];
  /** true khi có người khác ngoài người gửi đã đọc. */
  read: boolean;
  /** Reaction đã gom theo emoji; loại nào được thả sớm nhất đứng đầu. */
  reactions: MessageReaction[];
}

/**
 * Bản rút gọn của một tin nhắn, đủ để vẽ một dòng trong danh sách kết quả tìm kiếm, tin đã ghim,
 * tin đã lưu. Khác `Message` ở chỗ có `conversationId` và tên người gửi, vì các danh sách này
 * có thể chứa tin của nhiều đoạn chat khác nhau.
 */
export interface MessageSnippet {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  content: string;
  type: MessageType;
  fileName?: string;
  /** Chuỗi ISO. */
  timestamp: string;
  /** Lúc được ghim (chuỗi ISO), chỉ có ở danh sách tin ghim; dùng để xếp ghim mới nhất lên đầu. */
  pinnedAt?: string;
}

/** Một tin đã lưu để xem sau ("Saved items"). */
export interface SavedItem {
  messageId: string;
  /** Lúc bấm lưu (chuỗi ISO). */
  savedAt: string;
  message: MessageSnippet;
}

export interface Conversation {
  id: string;
  /** Người còn lại trong cuộc trò chuyện (không phải mình). */
  user: User;
  /** Nội dung rút gọn của tin nhắn cuối, để hiện ở danh sách chat. */
  lastMessage: string;
  /** Giờ của tin nhắn cuối, đã format sẵn để hiển thị. */
  timestamp: string;
  unreadCount: number;
}

/**
 * Một dòng trong danh sách tin nhắn: tin nhắn kèm cách hiển thị nó, vì cách hiển thị
 * phụ thuộc vào các tin xung quanh (xem `lib/message-layout.ts`).
 */
export interface MessageListItem {
  message: Message;
  /** Tin nối tiếp cùng người gửi trong vài phút: ẩn avatar và tên. */
  compact: boolean;
  /** Dấu "Sent / Seen", chỉ có ở tin cuối cùng của mình. */
  status?: "sent" | "seen";
}

/** Các tin trong cùng một ngày, dưới một nhãn "Today" / "Yesterday" / "Oct 22, 2026". */
export interface MessageDateGroup {
  label: string;
  items: MessageListItem[];
}
