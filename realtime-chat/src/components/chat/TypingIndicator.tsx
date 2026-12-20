"use client";

import { selectTypingUser, useChatStore } from "@/stores/chat.store";

/** Luôn giữ chỗ một dòng để khung chat không nhảy khi người kia bắt đầu / ngừng gõ. */
export function TypingIndicator() {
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
