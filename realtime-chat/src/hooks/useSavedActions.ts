import {
  addBookmark,
  removeBookmark,
} from "@/services/chat.service";
import { useSavedStore } from "@/stores/saved.store";
import type { Message } from "@/types/chat";

// Lưu / bỏ lưu một tin: REST thành công mới đổi store, nên lỗi thì giao diện vẫn đúng với server.
// Cả hai hàm ném lỗi lên cho chỗ gọi báo cho người dùng.

/**
 * Lưu một tin để xem sau. Cần `conversationId` và tên người gửi vì tin trong store không mang
 * theo hai thứ đó, mà danh sách "Saved items" gồm tin của mọi đoạn chat.
 */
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
