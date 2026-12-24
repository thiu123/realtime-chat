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

const LOAD_TRIGGER_PX = 200;

export function useOlderMessages(scrollRef: RefObject<HTMLDivElement | null>) {
  const messages = useChatStore((state) => state.messages);
  const hasMore = useChatStore((state) => state.hasMoreMessages);
  const loadingOlder = useChatStore((state) => state.loadingOlder);
  const olderError = useChatStore((state) => state.olderError);
  const messagesLoading = useChatStore((state) => state.messagesLoading);

  // Chiều cao và vị trí cuộn NGAY TRƯỚC khi ghép tin cũ vào, để khôi phục sau đó.
  const restoreRef = useRef<{ height: number; top: number } | null>(null);

  const loadOlder = useCallback(async () => {
    // Đọc state mới nhất vì hàm có thể bị gọi liên tiếp trước khi React kịp render lại.
    const store = useChatStore.getState();
    const conversationId = store.activeConversationId;
    const oldest = store.messages[0];

    if (!conversationId || !oldest) return;
    if (!store.hasMoreMessages || store.loadingOlder || store.messagesLoading) {
      return;
    }

    store.setOlderStatus({ loading: true, error: false });

    try {
      const page = await getMessages(conversationId, oldest.id);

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

  // Tin cũ chèn lên ĐẦU nên bù phần chiều cao tăng thêm để tin đang đọc đứng yên; dùng layout effect để chạy trước khi vẽ, tránh giật.
  useLayoutEffect(() => {
    const element = scrollRef.current;
    const snapshot = restoreRef.current;
    if (!element || !snapshot) return;
 
    restoreRef.current = null;
    element.scrollTop =
      snapshot.top + (element.scrollHeight - snapshot.height);
  }, [messages, scrollRef]);

  // Đang lỗi thì không tự thử lại mỗi lần cuộn, chờ người dùng bấm "Try again".
  const loadIfNearTop = useCallback(() => {
    const element = scrollRef.current;
    if (!element || useChatStore.getState().olderError) return;

    if (element.scrollTop < LOAD_TRIGGER_PX) {
      void loadOlder();
    }
  }, [loadOlder, scrollRef]);

  // Màn hình cao / ít tin: trang đầu chưa lấp đầy khung nên sự kiện scroll không bao giờ bắn; tự tải tiếp cho tới khi đủ dài hoặc hết tin.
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
