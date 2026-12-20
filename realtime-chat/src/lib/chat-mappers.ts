import { resolveFileUrl } from "@/lib/files";
import type {
  ApiBookmark,
  ApiConversation,
  ApiMessage,
  ApiMessageReaction,
  ApiUser,
} from "@/types/api";
import type {
  Conversation,
  Message,
  MessageReaction,
  MessageSnippet,
  SavedItem,
  User,
} from "@/types/chat";

/**
 * Chuyển dữ liệu từ backend (ApiXxx) sang dữ liệu cho giao diện (types/chat).
 * Gom về một file để khi backend đổi field, chỉ phải sửa ở đây.
 */

/** Giờ hiển thị cạnh mỗi cuộc trò chuyện, ví dụ "9:41 PM". */
export const formatTime = (isoDate: string): string =>
  new Date(isoDate).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

/** Dòng chữ xem trước hiển thị dưới tên người trong danh sách chat. */
export const getConversationPreview = (
  message?: ApiMessage | null,
): string => {
  if (!message) return "No messages yet";
  if (message.type === "image" && !message.content) return "Photo";
  if (message.type === "file" && !message.content) {
    return message.fileName ? `File: ${message.fileName}` : "File";
  }

  return message.content || "New message";
};

export const toUIConversation = (
  conversation: ApiConversation,
  currentUserId: string,
): Conversation => {
  // Chat 1-1 nên "người kia" là người tham gia không phải mình.
  const otherUser = conversation.participants.find(
    (participant) => participant.id !== currentUserId,
  );

  return {
    id: conversation.id,
    user: {
      id: otherUser?.id ?? "",
      name: otherUser?.name ?? "Unknown",
      avatar: otherUser?.avatar ?? "",
      statusEmoji: otherUser?.statusEmoji ?? "",
      statusText: otherUser?.statusText ?? "",
      online: false, // sẽ được cập nhật lại qua sự kiện presence
    },
    lastMessage: getConversationPreview(conversation.lastMessage),
    timestamp: conversation.lastMessageAt
      ? formatTime(conversation.lastMessageAt)
      : "",
    unreadCount: conversation.unreadCount ?? 0,
  };
};

/**
 * Backend trả mỗi reaction là một dòng (tin nhắn, người, emoji); UI cần gom theo emoji để vẽ
 * "👍 2". Sắp theo giờ thả để loại emoji nào xuất hiện trước thì đứng trước, và thứ tự này
 * không nhảy lung tung mỗi lần có người thả thêm.
 */
export const groupReactions = (
  reactions?: ApiMessageReaction[],
): MessageReaction[] => {
  const ordered = [...(reactions ?? [])].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );

  const userIdsByEmoji = new Map<string, string[]>();
  for (const { emoji, userId } of ordered) {
    userIdsByEmoji.set(emoji, [...(userIdsByEmoji.get(emoji) ?? []), userId]);
  }

  return [...userIdsByEmoji].map(([emoji, userIds]) => ({ emoji, userIds }));
};

export const toUIMessage = (message: ApiMessage): Message => {
  // Backend trả `reads` là các dòng (tin nhắn, người đọc); UI chỉ cần danh sách id.
  const readBy = (message.reads ?? []).map((read) => read.userId);

  return {
    id: message.id,
    senderId: message.senderId,
    content: message.content,
    type: message.type || "text",
    timestamp: message.createdAt,
    // Đổi đường dẫn server ("/api/uploads/...") thành URL đầy đủ ngay ở đây, để mọi nơi vẽ ảnh/file
    // (dòng tin, lightbox, panel ảnh) dùng thẳng mà không phải tự nối origin.
    imageUrl: resolveFileUrl(message.imageUrl),
    fileUrl: resolveFileUrl(message.fileUrl),
    fileName: message.fileName ?? undefined,
    fileSize: message.fileSize ?? undefined,
    pinnedAt: message.pinnedAt ?? undefined,
    readBy,
    // Người gửi luôn nằm sẵn trong readBy, nên >1 nghĩa là người kia đã đọc.
    read: readBy.length > 1,
    reactions: groupReactions(message.reactions),
  };
};

/** Người dùng của API -> người dùng của UI (bỏ email, bỏ null). */
export const toUIUser = (user: ApiUser): User => ({
  id: user.id,
  name: user.name,
  avatar: user.avatar ?? "",
  statusEmoji: user.statusEmoji ?? "",
  statusText: user.statusText ?? "",
  online: user.online,
});

/** Tin nhắn của API -> bản rút gọn cho danh sách tìm kiếm / ghim / đã lưu. */
export const toMessageSnippet = (message: ApiMessage): MessageSnippet => ({
  id: message.id,
  conversationId: message.conversationId,
  senderId: message.senderId,
  senderName: message.sender?.name ?? "Someone",
  content: message.content,
  type: message.type || "text",
  fileName: message.fileName ?? undefined,
  timestamp: message.createdAt,
  pinnedAt: message.pinnedAt ?? undefined,
});

export const toSavedItem = (bookmark: ApiBookmark): SavedItem => ({
  messageId: bookmark.messageId,
  savedAt: bookmark.createdAt,
  message: toMessageSnippet(bookmark.message),
});

/** Dòng chữ mô tả một tin trong danh sách (kết quả tìm kiếm, tin ghim, tin đã lưu). */
export const getSnippetText = (snippet: MessageSnippet): string => {
  if (snippet.content) return snippet.content;
  if (snippet.type === "image") return "Photo";
  if (snippet.type === "file") {
    return snippet.fileName ? `File: ${snippet.fileName}` : "File";
  }
  return "Message";
};
