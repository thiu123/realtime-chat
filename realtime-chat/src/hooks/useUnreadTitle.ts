"use client";

import { useEffect } from "react";

import { useChatStore } from "@/stores/chat.store";
import { useNotificationStore } from "@/stores/notification.store";

const COUNT_PREFIX = /^\(\d+\+?\)\s*/;

// Đếm cùng nguồn với huy hiệu ở sidebar, đoạn đã tắt thông báo chỉ tính số mention.
export function useUnreadTitle() {
  const mutedConversations = useNotificationStore(
    (state) => state.mutedConversations,
  );
  const totalUnread = useChatStore((state) =>
    state.conversations.reduce(
      (sum, conversation) =>
        sum +
        (mutedConversations[conversation.id]
          ? conversation.unreadMentionCount
          : conversation.unreadCount),
      0,
    ),
  );

  useEffect(() => {
    const label = totalUnread > 99 ? "99+" : String(totalUnread);

    // Lấy tên gốc từ tiêu đề hiện tại thay vì ghi cứng, để không đè tiêu đề Next.js đặt.
    const apply = () => {
      const baseTitle = document.title.replace(COUNT_PREFIX, "");
      const wanted = totalUnread > 0 ? `(${label}) ${baseTitle}` : baseTitle;

      // Chỉ ghi khi khác, nếu không ghi sẽ kích hoạt observer bên dưới và lặp mãi.
      if (document.title !== wanted) document.title = wanted;
    };

    apply();

    // Next.js đặt tiêu đề kiểu streaming, có thể ghi lại "NexusChat" SAU khi hook chạy và xoá số đếm: theo dõi <head> để đặt lại.
    const observer = new MutationObserver(apply);
    observer.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      document.title = document.title.replace(COUNT_PREFIX, "");
    };
  }, [totalUnread]);
}
