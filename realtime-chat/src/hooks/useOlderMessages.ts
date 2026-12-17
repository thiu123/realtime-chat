"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type RefObject,
} from "react";

import { toUIMessage } from "@/lib/chat-mappers";
import { getMessages } from "@/services/chat.service";
import { useChatStore } from "@/stores/chat.store";

/** Cuộn tới cách đỉnh bao nhiêu px thì bắt đầu tải thêm tin cũ (tải sớm cho khỏi thấy khựng). */
const LOAD_TRIGGER_PX = 200;

/**
 * Cuộn vô hạn theo chiều ngược: kéo lên đầu danh sách thì tải thêm tin cũ.
 * Trang tin mới nhất do `useChatData` tải; hook này lo các trang cũ hơn.
 *
 * @param scrollRef khung cuộn của danh sách tin nhắn.
 */
export function useOlderMessages(scrollRef: RefObject<HTMLDivElement | null>) {
  const messages = useChatStore((state) => state.messages);
  const hasMore = useChatStore((state) => state.hasMoreMessages);
  const loadingOlder = useChatStore((state) => state.loadingOlder);
  const olderError = useChatStore((state) => state.olderError);
  const messagesLoading = useChatStore((state) => state.messagesLoading);

  // Chiều cao và vị trí cuộn NGAY TRƯỚC khi ghép tin cũ vào, để khôi phục sau đó.
  const restoreRef = useRef<{ height: number; top: number } | null>(null);

  const loadOlder = useCallback(async () => {
    // Đọc state mới nhất thay vì biến trong render, vì hàm này có thể bị gọi liên tiếp
    // (mỗi lần cuộn một nhịp) trước khi React kịp render lại.
    const store = useChatStore.getState();
    const conversationId = store.activeConversationId;
    const oldest = store.messages[0];

    if (!conversationId || !oldest) return;
    if (!store.hasMoreMessages || store.loadingOlder || store.messagesLoading) {
      return;
    }

    store.setOlderStatus({ loading: true, error: false });

    try {
      // Dùng id tin cũ nhất đang hiện làm mốc: server trả các tin ngay phía trước nó.
      const page = await getMessages(conversationId, oldest.id);

      // Người dùng đã sang đoạn chat khác trong lúc chờ: bỏ kết quả này.
      if (useChatStore.getState().activeConversationId !== conversationId) {
        return;
      }

      const element = scrollRef.current;
      if (element) {
        restoreRef.current = {
          height: element.scrollHeight,
          top: element.scrollTop,
        };
      }

      store.prependMessages(
        conversationId,
        page.messages.map(toUIMessage),
        page.hasMore,
      );
    } catch (error) {
      console.error("Không tải được tin nhắn cũ:", error);

      if (useChatStore.getState().activeConversationId === conversationId) {
        store.setOlderStatus({ loading: false, error: true });
      }
    }
  }, [scrollRef]);

  // Tin cũ được chèn lên ĐẦU nên mọi thứ bị đẩy xuống. Bù đúng phần chiều cao tăng thêm
  // để tin người dùng đang đọc đứng yên. Dùng layout effect để chạy trước khi trình duyệt vẽ,
  // nếu không sẽ thấy màn hình giật một nhịp.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    const snapshot = restoreRef.current;
    if (!element || !snapshot) return;

    restoreRef.current = null;
    element.scrollTop =
      snapshot.top + (element.scrollHeight - snapshot.height);
  }, [messages, scrollRef]);

  // Gắn vào onScroll của khung cuộn. Đang lỗi thì không tự thử lại mỗi lần cuộn,
  // chờ người dùng bấm nút "Try again".
  const loadIfNearTop = useCallback(() => {
    const element = scrollRef.current;
    if (!element || useChatStore.getState().olderError) return;

    if (element.scrollTop < LOAD_TRIGGER_PX) {
      void loadOlder();
    }
  }, [loadOlder, scrollRef]);

  // Trường hợp màn hình cao / ít tin: trang đầu chưa lấp đầy khung nên không có gì để cuộn,
  // sự kiện scroll không bao giờ bắn. Tự tải tiếp cho tới khi đủ dài hoặc hết tin.
  useEffect(() => {
    const element = scrollRef.current;
    if (!element || messagesLoading || !hasMore) return;
    if (loadingOlder || olderError) return;

    if (element.scrollHeight <= element.clientHeight) {
      void loadOlder();
    }
  }, [
    messages,
    hasMore,
    loadingOlder,
    olderError,
    messagesLoading,
    loadOlder,
    scrollRef,
  ]);

  return { loadOlder, loadIfNearTop };
}
