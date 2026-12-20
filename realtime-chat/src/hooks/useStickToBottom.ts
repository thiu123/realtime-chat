"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";

import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";

/** Cách đáy bao nhiêu px thì vẫn coi là "đang đọc ở cuối" và tự cuộn khi có tin mới. */
const STICK_TO_BOTTOM_PX = 160;

/**
 * Có tin mới thì cuộn xuống cuối danh sách, trừ khi người dùng đang cuộn lên đọc tin cũ.
 * Tin do chính mình gửi thì luôn cuộn xuống. Tin cũ vừa được chèn lên đầu thì không cuộn
 * (vị trí lúc đó do `useOlderMessages` giữ).
 *
 * @param scrollRef khung cuộn của danh sách tin nhắn.
 * @returns `bottomRef` gắn vào phần tử cuối danh sách; `updateStickiness` gọi trong onScroll.
 */
export function useStickToBottom(scrollRef: RefObject<HTMLDivElement | null>) {
  const messages = useChatStore((state) => state.messages);
  const currentUserId = useAuthStore((state) => state.user?.id);

  const bottomRef = useRef<HTMLDivElement>(null);
  /** Người dùng đang ở gần đáy hay đã cuộn lên trên. */
  const stickRef = useRef(true);
  // Nhớ số tin, id tin đầu và tin cuối của lần trước để biết lần này là "tải lần đầu",
  // "thêm tin mới vào cuối" hay "chèn tin cũ lên đầu".
  const lastCountRef = useRef(0);
  const firstIdRef = useRef<string | undefined>(undefined);
  const lastIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const isFirstLoad = lastCountRef.current === 0;
    const firstMessage = messages[0];
    const lastMessage = messages[messages.length - 1];
    const sentByMe = lastMessage?.senderId === currentUserId;

    // Đầu đổi, cuối giữ nguyên: tin cũ vừa được chèn lên đầu.
    const isPrepend =
      !isFirstLoad &&
      firstMessage?.id !== firstIdRef.current &&
      lastMessage?.id === lastIdRef.current;

    lastCountRef.current = messages.length;
    firstIdRef.current = firstMessage?.id;
    lastIdRef.current = lastMessage?.id;

    if (isPrepend) return;
    if (!isFirstLoad && !stickRef.current && !sentByMe) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    bottomRef.current?.scrollIntoView({
      behavior: isFirstLoad || reduceMotion ? "auto" : "smooth",
    });
  }, [messages, currentUserId]);

  const updateStickiness = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;

    stickRef.current =
      element.scrollHeight - element.scrollTop - element.clientHeight <
      STICK_TO_BOTTOM_PX;
  }, [scrollRef]);

  return { bottomRef, updateStickiness };
}
