"use client";

import { useEffect } from "react";

import { openThread } from "@/hooks/useThread";
import { toUIMessage } from "@/lib/chat-mappers";
import { getMessages } from "@/services/chat.service";
import { useChatStore } from "@/stores/chat.store";
import { useUiStore } from "@/stores/ui.store";

const MAX_JUMP_PAGES = 10;

// Mức tối đa backend cho phép, để tới tin cũ bằng ít request hơn.
const JUMP_PAGE_SIZE = 100;

const HIGHLIGHT_MS = 2500;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Chỉ ghi nhận yêu cầu vào store; việc thật do useJumpToMessage ở MessageList làm.
export function jumpToMessage(
  conversationId: string,
  messageId: string,
  threadId?: string,
) {
  const chat = useChatStore.getState();
  const ui = useUiStore.getState();

  const exists = chat.conversations.some(
    (conversation) => conversation.id === conversationId,
  );
  if (!exists) {
    ui.showNotice("That conversation isn’t available any more.");
    return;
  }

  if (threadId) {
    // Mở thread SAU khi đổi đoạn chat, vì đổi đoạn chat sẽ đóng thread đang mở.
    chat.setActiveConversationId(conversationId);
    openThread(threadId, messageId);
    ui.setMobileListOpen(false);
    return;
  }

  // Đặt mục tiêu TRƯỚC khi đổi đoạn chat: hook đọc cả hai trong cùng một lần vẽ.
  chat.setJumpTarget({ conversationId, messageId });
  chat.setActiveConversationId(conversationId);
  ui.setMobileListOpen(false);
}

// Chỉ gắn ở MỘT nơi (MessageList) vì cần danh sách tin đã được vẽ để cuộn tới.
export function useJumpToMessage() {
  const jumpTarget = useChatStore((state) => state.jumpTarget);
  const activeConversationId = useChatStore(
    (state) => state.activeConversationId,
  );
  const loading = useChatStore((state) => state.messagesLoading);
  const error = useChatStore((state) => state.messagesError);
  const highlightedId = useChatStore((state) => state.highlightedMessageId);

  useEffect(() => {
    if (!jumpTarget) return;

    const chat = () => useChatStore.getState();

    // Đã sang đoạn chat khác hoặc tải lỗi: bỏ yêu cầu cũ, kẻo lần sau quay lại lại tự nhảy.
    if (jumpTarget.conversationId !== activeConversationId || error) {
      chat().setJumpTarget(null);
      return;
    }

    if (loading) return;

    let cancelled = false;
    const { conversationId, messageId } = jumpTarget;
    const isLoaded = () => chat().messages.some((message) => message.id === messageId);

    const find = async () => {
      for (let page = 0; page <= MAX_JUMP_PAGES; page++) {
        if (cancelled) return;

        if (isLoaded()) {
          chat().setJumpTarget(null);
          chat().setHighlightedMessageId(messageId);
          return;
        }

        const oldest = chat().messages[0];
        if (page === MAX_JUMP_PAGES || !chat().hasMoreMessages || !oldest) break;

        // Cuộn vô hạn đang tải một trang cũ thì đợi nó xong, đừng tải chồng lên nhau.
        for (let wait = 0; wait < 50 && chat().loadingOlder; wait++) {
          await sleep(100);
        }
        if (chat().loadingOlder) break;
        if (isLoaded()) continue;

        chat().setOlderStatus({ loading: true, error: false });
        try {
          const data = await getMessages(
            conversationId,
            chat().messages[0].id,
            JUMP_PAGE_SIZE,
          );
          // Sang đoạn chat khác trong lúc chờ: store đã tự xoá trạng thái đang tải.
          if (chat().activeConversationId !== conversationId) return;

          chat().prependMessages(
            conversationId,
            data.messages.map(toUIMessage),
            data.hasMore,
          );
        } catch (caught) {
          console.error("Không tải được tin nhắn cũ để tìm tin:", caught);
          if (chat().activeConversationId === conversationId) {
            chat().setOlderStatus({ loading: false, error: true });
          }
          break;
        }
      }

      if (cancelled) return;
      chat().setJumpTarget(null);
      useUiStore
        .getState()
        .showNotice(
          chat().hasMoreMessages
            ? "Couldn’t reach that message. Scroll up to load older ones."
            : "Couldn’t find that message. It may have been deleted.",
        );
    };

    void find();

    return () => {
      cancelled = true;
    };
  }, [jumpTarget, activeConversationId, loading, error]);

  useEffect(() => {
    if (!highlightedId) return;

    // Đợi một khung hình cho dòng tin được vẽ ra rồi mới tìm trong DOM.
    const frame = requestAnimationFrame(() => {
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      document.getElementById(`message-${highlightedId}`)?.scrollIntoView({
        block: "center",
        behavior: reduceMotion ? "auto" : "smooth",
      });
    });

    const timer = setTimeout(() => {
      useChatStore.getState().setHighlightedMessageId(null);
    }, HIGHLIGHT_MS);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [highlightedId]);
}
