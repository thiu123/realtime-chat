"use client";

import { useCallback } from "react";

import { chatSocket } from "@/services/socket.service";
import { useChatStore } from "@/stores/chat.store";
import type { MessageType } from "@/types/api";

// Sửa / xoá chỉ cần id tin nhắn (server tự biết tin thuộc cuộc trò chuyện nào và
// ai đang gửi), nên là hàm thường, không phụ thuộc state: component nào cần thì import
// thẳng (`import { deleteMessage } from "@/hooks/useChatActions"`), không phải nhận qua props.
export const editMessage = (messageId: string, content: string) =>
  chatSocket.updateMessage({ messageId, content });

export const deleteMessage = (messageId: string) =>
  chatSocket.deleteMessage({ messageId });

// Thả / gỡ emoji: cũng chỉ cần id tin nhắn + emoji. Không cập nhật giao diện ở đây,
// server gửi lại `reactionUpdated` cho cả hai người (kể cả người vừa bấm) rồi store mới đổi.
export const toggleReaction = (messageId: string, emoji: string) =>
  chatSocket.toggleReaction({ messageId, emoji });

// Ghim / bỏ ghim: ai trong đoạn chat cũng làm được. Server phát `messageUpdated` rồi store mới đổi,
// nên hàm này chỉ trả về Promise để chỗ gọi biết có bị từ chối không (ví dụ quá 50 tin ghim).
export const pinMessage = (messageId: string, pinned: boolean) =>
  chatSocket.pinMessage({ messageId, pinned });

// Đánh dấu chưa đọc từ một tin của người kia trở xuống. Cũng đổi giao diện qua sự kiện server gửi lại.
export const markMessageUnread = (messageId: string) =>
  chatSocket.markAsUnread({ messageId });

/** Thông tin kèm theo khi gửi tin có ảnh hoặc file (đã tải lên server trước đó). */
export interface MessageAttachment {
  imageUrl?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
}

/**
 * Các hành động cần biết đoạn chat đang mở (gửi tin, báo "đang gõ").
 *
 * Gom vào một hook để component không phải tự lo lấy conversationId hiện tại
 * mỗi lần gửi. Không cần gửi userId: server lấy danh tính từ token của socket.
 */
export function useChatActions() {
  const activeConversationId = useChatStore(
    (state) => state.activeConversationId,
  );

  // Trả về Promise: reject kèm câu báo lỗi của server nếu tin không được lưu (đã chặn nhau...),
  // để ô soạn tin giữ lại chữ và hiện lỗi thay vì mất tin trong im lặng.
  const sendMessage = useCallback(
    async (
      content: string,
      type: MessageType = "text",
      attachment: MessageAttachment = {},
    ) => {
      if (!activeConversationId) return;

      await chatSocket.sendMessage({
        conversationId: activeConversationId,
        content,
        type,
        ...attachment,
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
