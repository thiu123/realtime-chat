"use client";

import { useEffect } from "react";

import { toUIMessage } from "@/lib/chat-mappers";
import { getMessages } from "@/services/chat.service";
import { useChatStore } from "@/stores/chat.store";
import { useUiStore } from "@/stores/ui.store";

/** Tin cũ hơn trang đầu thì tải thêm tối đa bấy nhiêu trang (30 tin/trang) để đi tìm, rồi bỏ cuộc. */
const MAX_JUMP_PAGES = 10;

/** Làm nổi bật tin vừa cuộn tới trong bấy nhiêu mili-giây. */
const HIGHLIGHT_MS = 2500;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Mở đoạn chat chứa tin này và cuộn tới nó (từ kết quả tìm kiếm, tin đã ghim, tin đã lưu).
 *
 * Hàm này chỉ GHI NHẬN yêu cầu vào store. Việc thật sự (đợi tin tải xong, tải thêm tin cũ nếu tin
 * nằm xa, cuộn, làm nổi bật) do `useJumpToMessage` ở MessageList làm.
 */
export function jumpToMessage(conversationId: string, messageId: string) {
  const chat = useChatStore.getState();
  const ui = useUiStore.getState();

  const exists = chat.conversations.some(
    (conversation) => conversation.id === conversationId,
  );
  if (!exists) {
    ui.showNotice("That conversation isn’t available any more.");
    return;
  }

  // Đặt mục tiêu TRƯỚC khi đổi đoạn chat: hook đọc cả hai trong cùng một lần vẽ.
  chat.setJumpTarget({ conversationId, messageId });
  chat.setActiveConversationId(conversationId);
  // Màn hình nhỏ: chuyển từ danh sách chat sang khung chat.
  ui.setMobileListOpen(false);
}

/**
 * Thực hiện yêu cầu do `jumpToMessage` ghi lại. Chỉ gắn ở MỘT nơi (MessageList), vì nó cần
 * danh sách tin nhắn đã được vẽ ra để cuộn tới.
 *
 * Tin nằm ngoài trang mới nhất thì tải lùi từng trang cũ (cùng cách với cuộn vô hạn) cho tới khi
 * thấy, tối đa MAX_JUMP_PAGES trang. Không thấy thì để nguyên đoạn chat và báo nhẹ.
 */
export function useJumpToMessage() {
  const jumpTarget = useChatStore((state) => state.jumpTarget);
  const activeConversationId = useChatStore(
    (state) => state.activeConversationId,
  );
  const loading = useChatStore((state) => state.messagesLoading);
  const error = useChatStore((state) => state.messagesError);
  const highlightedId = useChatStore((state) => state.highlightedMessageId);

  // 1. Đi tìm tin.
  useEffect(() => {
    if (!jumpTarget) return;

    const chat = () => useChatStore.getState();

    // Người dùng đã sang đoạn chat khác, hoặc đoạn chat không tải được: bỏ yêu cầu cũ, kẻo lần sau
    // quay lại đoạn đó lại tự nhảy.
    if (jumpTarget.conversationId !== activeConversationId || error) {
      chat().setJumpTarget(null);
      return;
    }

    // Đang tải trang đầu của đoạn chat mới mở: đợi xong rồi mới tìm.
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
          const data = await getMessages(conversationId, chat().messages[0].id);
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
        .showNotice("Couldn’t find that message. It may have been deleted.");
    };

    void find();

    return () => {
      cancelled = true;
    };
  }, [jumpTarget, activeConversationId, loading, error]);

  // 2. Tin đã nằm trong danh sách: cuộn tới giữa màn hình, giữ nổi bật vài giây rồi thôi.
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
