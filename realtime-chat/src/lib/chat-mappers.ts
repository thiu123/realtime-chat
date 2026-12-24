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

export const formatTime = (isoDate: string): string =>
  new Date(isoDate).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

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
  const members = conversation.participants.map(toUIUser);
  const isChannel = conversation.type === "channel";
  const other = isChannel
    ? undefined
    : (members.find((member) => member.id !== currentUserId) ?? {
        id: "",
        name: "Unknown",
        avatar: "",
      });

  return {
    id: conversation.id,
    type: conversation.type ?? "direct",
    name: isChannel ? (conversation.name ?? "channel") : (other?.name ?? ""),
    description: conversation.description ?? "",
    isPrivate: conversation.isPrivate ?? false,
    createdById: conversation.createdById ?? null,
    adminIds: conversation.adminIds ?? [],
    user: other,
    members,
    lastMessage: getConversationPreview(conversation.lastMessage),
    timestamp: conversation.lastMessageAt
      ? formatTime(conversation.lastMessageAt)
      : "",
    unreadCount: conversation.unreadCount ?? 0,
    unreadMentionCount: conversation.unreadMentionCount ?? 0,
  };
};

// Sắp theo giờ thả để thứ tự emoji không nhảy lung tung mỗi lần có người thả thêm.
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

export const toMentionedUserIds = (message: ApiMessage): string[] =>
  (message.mentions ?? []).map((mention) => mention.userId);

export const toUIMessage = (message: ApiMessage): Message => {
  const readBy = (message.reads ?? []).map((read) => read.userId);

  return {
    id: message.id,
    senderId: message.senderId,
    content: message.content,
    type: message.type || "text",
    timestamp: message.createdAt,
    // Đổi đường dẫn server thành URL đầy đủ ngay ở đây để mọi nơi vẽ ảnh/file dùng thẳng.
    imageUrl: resolveFileUrl(message.imageUrl),
    fileUrl: resolveFileUrl(message.fileUrl),
    fileName: message.fileName ?? undefined,
    fileSize: message.fileSize ?? undefined,
    pinnedAt: message.pinnedAt ?? undefined,
    editedAt: message.editedAt ?? undefined,
    replyToId: message.replyToId ?? undefined,
    replyTo: message.replyTo ? toMessageSnippet(message.replyTo) : undefined,
    readBy,
    // Người gửi luôn nằm trong readBy nên >1 nghĩa là người kia đã đọc.
    read: readBy.length > 1,
    reactions: groupReactions(message.reactions),
    mentionedUserIds: toMentionedUserIds(message),
  };
};

export const toUIUser = (user: ApiUser): User => ({
  id: user.id,
  name: user.name,
  avatar: user.avatar ?? "",
  statusEmoji: user.statusEmoji ?? "",
  statusText: user.statusText ?? "",
  online: user.online,
});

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

export const getSnippetText = (
  snippet: Pick<MessageSnippet, "type" | "fileName"> & { content?: string },
): string => {
  if (snippet.content) return snippet.content;
  if (snippet.type === "image") return "Photo";
  if (snippet.type === "file") {
    return snippet.fileName ? `File: ${snippet.fileName}` : "File";
  }
  return "Message";
};
