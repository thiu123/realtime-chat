"use client";

import { useCallback } from "react";

import { chatSocket } from "@/services/socket.service";
import { useChatStore } from "@/stores/chat.store";
import type { MessageType } from "@/types/api";

// Hàm thường, không phụ thuộc state: server tự biết đoạn chat và người gửi từ id tin.
export const editMessage = (messageId: string, content: string) =>
  chatSocket.updateMessage({ messageId, content });

export const deleteMessage = (messageId: string) =>
  chatSocket.deleteMessage({ messageId });

// Không đổi giao diện ở đây: store đổi khi server gửi lại reactionUpdated cho cả hai người.
export const toggleReaction = (messageId: string, emoji: string) =>
  chatSocket.toggleReaction({ messageId, emoji });

// Store đổi khi server phát messageUpdated; Promise để chỗ gọi biết có bị từ chối không (vd quá 50 tin ghim).
export const pinMessage = (messageId: string, pinned: boolean) =>
  chatSocket.pinMessage({ messageId, pinned });

export const markMessageUnread = (messageId: string) =>
  chatSocket.markAsUnread({ messageId });

export interface MessageExtras {
  replyToId?: string;
  threadId?: string;
  imageUrl?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
}

// Không cần gửi userId: server lấy danh tính từ token của socket.
export function useChatActions() {
  const activeConversationId = useChatStore(
    (state) => state.activeConversationId,
  );

  // Reject kèm lỗi của server nếu tin không được lưu (đã chặn nhau...) để ô soạn tin giữ lại chữ.
  const sendMessage = useCallback(
    async (
      content: string,
      type: MessageType = "text",
      extras: MessageExtras = {},
    ) => {
      if (!activeConversationId) return;

      await chatSocket.sendMessage({
        conversationId: activeConversationId,
        content,
        type,
        ...extras,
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

  return { sendMessage, setTyping };
}
