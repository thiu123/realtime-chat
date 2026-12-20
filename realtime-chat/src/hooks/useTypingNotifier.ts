"use client";

import { useEffect, useRef } from "react";

const TYPING_IDLE_DELAY = 1200;

export function useTypingNotifier(onTypingChange?: (isTyping: boolean) => void) {
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  };

  const handleInputChange = (value: string) => {
    if (!value.trim()) {
      stopTyping();
      return;
    }

    onTypingChange?.(true);

    clearTimer();
    idleTimerRef.current = setTimeout(() => {
      onTypingChange?.(false);
      idleTimerRef.current = null;
    }, TYPING_IDLE_DELAY);
  };

  const stopTyping = () => {
    clearTimer();
    onTypingChange?.(false);
  };

  // Giữ bản mới nhất của hàm gửi để dùng lúc component bị gỡ (effect bên dưới chỉ chạy một lần).
  const onTypingChangeRef = useRef(onTypingChange);
  useEffect(() => {
    onTypingChangeRef.current = onTypingChange;
  });

  // Bị gỡ khi đang gõ dở (vd sang đoạn chat khác): báo "ngừng gõ" cho đoạn cũ, nếu không dòng "đang gõ…" bên người kia bị treo.
  useEffect(
    () => () => {
      if (idleTimerRef.current) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
        onTypingChangeRef.current?.(false);
      }
    },
    [],
  );

  return { handleInputChange, stopTyping };
}
