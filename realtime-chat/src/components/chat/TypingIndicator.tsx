"use client";

import { selectTypingUser, useChatStore } from "@/stores/chat.store";

/**
 * Dòng "… is typing" dưới ô nhập tin.
 * Luôn giữ chỗ một dòng để khung chat không nhảy lên xuống mỗi khi người kia bắt đầu hoặc ngừng gõ.
 */
export function TypingIndicator() {
  // `useChatSocket` ghi vào store khi nhận sự kiện userTyping.
  const userName = useChatStore(selectTypingUser);

  return (
    <p
      aria-live="polite"
      className="h-6 truncate px-1 pt-1 text-xs text-muted"
    >
      {userName ? (
        <>
          <span className="font-medium text-ink-2">{userName}</span> is typing…
        </>
      ) : null}
    </p>
  );
}
