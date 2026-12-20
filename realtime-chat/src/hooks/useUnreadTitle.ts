"use client";

import { useEffect } from "react";

import { useChatStore } from "@/stores/chat.store";
import { useNotificationStore } from "@/stores/notification.store";

/** Khớp phần "(3) " ở đầu tiêu đề để tách ra tên gốc của trang. */
const COUNT_PREFIX = /^\(\d+\+?\)\s*/;

/**
 * Hiện tổng số tin chưa đọc trên tiêu đề tab: "(3) NexusChat". Nhờ vậy người dùng đang ở tab khác
 * vẫn thấy có tin mới. Đếm từ cùng nguồn với huy hiệu ở sidebar (trừ các đoạn chat đã tắt thông báo).
 *
 * Chỉ dùng ở MỘT nơi (app/page.tsx).
 */
export function useUnreadTitle() {
  // Đoạn chat đã tắt thông báo thì không tính, giống Slack.
  const mutedConversations = useNotificationStore(
    (state) => state.mutedConversations,
  );
  const totalUnread = useChatStore((state) =>
    state.conversations.reduce(
      (sum, conversation) =>
        mutedConversations[conversation.id]
          ? sum
          : sum + conversation.unreadCount,
      0,
    ),
  );

  useEffect(() => {
    const label = totalUnread > 99 ? "99+" : String(totalUnread);

    // Đặt tiêu đề đúng theo số chưa đọc. Lấy tên gốc từ tiêu đề hiện tại thay vì ghi cứng,
    // để không đè lên tiêu đề Next.js đặt.
    const apply = () => {
      const baseTitle = document.title.replace(COUNT_PREFIX, "");
      const wanted = totalUnread > 0 ? `(${label}) ${baseTitle}` : baseTitle;

      // Chỉ ghi khi khác, nếu không ghi sẽ kích hoạt observer bên dưới và lặp mãi.
      if (document.title !== wanted) document.title = wanted;
    };

    apply();

    // Next.js đặt tiêu đề trang theo kiểu streaming: khi tải chậm, nó có thể ghi lại "NexusChat"
    // SAU khi hook này đã chạy và xoá mất số đếm. Theo dõi <head> để đặt lại ngay khi bị ghi đè.
    const observer = new MutationObserver(apply);
    observer.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true,
    });

    // Rời trang chat (đăng xuất...) thì trả tiêu đề về như cũ.
    return () => {
      observer.disconnect();
      document.title = document.title.replace(COUNT_PREFIX, "");
    };
  }, [totalUnread]);
}
