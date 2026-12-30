import {
  addBookmark,
  removeBookmark,
} from "@/services/chat.service";
import { useSavedStore } from "@/stores/saved.store";
import type { Message } from "@/types/chat";

// REST thành công mới đổi store; lỗi được ném lên cho chỗ gọi báo cho người dùng.

// Cần conversationId và tên người gửi vì tin trong store không mang theo, mà "Saved items" gồm tin của mọi đoạn chat.
export async function saveMessage(
  message: Message,
  conversationId: string,
  senderName: string,
) {
  const { createdAt } = await addBookmark(message.id);

  useSavedStore.getState().addItem({
    messageId: message.id,
    savedAt: createdAt,
    message: {
      id: message.id,
      conversationId,
      threadId: message.threadId,
      senderId: message.senderId,
      senderName,
      content: message.content ?? "",
      type: message.type,
      fileName: message.fileName,
      timestamp: message.timestamp,
    },
  });
}

export async function unsaveMessage(messageId: string) {
  await removeBookmark(messageId);
  useSavedStore.getState().removeItem(messageId);
}
