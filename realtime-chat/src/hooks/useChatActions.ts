"use client";

import { useCallback } from "react";

import { chatSocket } from "@/services/socket.service";
import { useChatStore } from "@/stores/chat.store";
import type { MessageType } from "@/types/api";

// Sửa / xoá chỉ cần id tin nhắn (server tự biết tin thuộc cuộc trò chuyện nào và
// ai đang gửi), nên là hàm thường, không phụ thuộc state.
const editMessage = (messageId: string, content: string) =>
  chatSocket.updateMessage({ messageId, content });

const deleteMessage = (messageId: string) =>
  chatSocket.deleteMessage({ messageId });

/**
 * Các hành động người dùng gửi lên server qua WebSocket.
 *
 * Gom vào một hook để component không phải tự lo lấy conversationId hiện tại
 * mỗi lần gửi. Không cần gửi userId: server lấy danh tính từ token của socket.
 */
export function useChatActions() {
  const activeConversationId = useChatStore(
    (state) => state.activeConversationId,
  );

  const sendMessage = useCallback(
    (content: string, type: MessageType = "text", imageUrl?: string) => {
      if (!activeConversationId) return;

      chatSocket.sendMessage({
        conversationId: activeConversationId,
        content,
        type,
        imageUrl,
      });
    },
    [activeConversationId],
  );

  const setTyping = useCallback(
    (isTyping: boolean) => {
      if (!activeConversationId) return;

      chatSocket.setTyping({ conversationId: activeConversationId, isTyping });
    },
    [activeConversationId],
  );

  return { sendMessage, editMessage, deleteMessage, setTyping };
}
