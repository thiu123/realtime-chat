interface TypingIndicatorProps {
  /** Tên người đang gõ, bỏ trống nếu không ai đang gõ. */
  userName?: string;
}

/**
 * Dòng "… is typing" dưới ô nhập tin.
 * Luôn giữ chỗ một dòng để khung chat không nhảy lên xuống mỗi khi người kia bắt đầu hoặc ngừng gõ.
 */
export function TypingIndicator({ userName }: TypingIndicatorProps) {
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
