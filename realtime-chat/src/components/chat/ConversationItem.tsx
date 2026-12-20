"use client";

import { BellOff, Pencil } from "lucide-react";

import { ChatAvatar } from "./ChatAvatar";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import {
  selectIsMuted,
  useNotificationStore,
} from "@/stores/notification.store";
import { useUiStore } from "@/stores/ui.store";
import type { Conversation } from "@/types/chat";

/**
 * Một dòng trong mục "Direct messages" của sidebar: avatar nhỏ, tên, số tin chưa đọc.
 * Có tin chưa đọc thì tên đậm và sáng hơn, giống Slack.
 *
 * - Có bản nháp chưa gửi (và không phải đoạn đang mở): hiện icon bút chì.
 * - Đã tắt thông báo: hiện icon chuông gạch, tên không đậm và số chưa đọc hiện mờ.
 */
export function ConversationItem({
  conversation,
}: {
  conversation: Conversation;
}) {
  const { user, unreadCount } = conversation;

  // Trả về boolean ngay trong selector: đổi đoạn chat thì chỉ dòng cũ và dòng mới vẽ lại.
  const isActive = useChatStore(
    (state) => state.activeConversationId === conversation.id,
  );
  const hasDraft = useChatStore((state) =>
    Boolean(state.drafts[conversation.id]),
  );
  const muted = useNotificationStore(selectIsMuted(conversation.id));
  const setActiveConversationId = useChatStore(
    (state) => state.setActiveConversationId,
  );
  const setMobileListOpen = useUiStore((state) => state.setMobileListOpen);

  const hasUnread = unreadCount > 0;
  // Đoạn chat đã tắt thông báo thì không "gọi" người dùng bằng chữ đậm.
  const highlight = hasUnread && !muted;

  const handleClick = () => {
    setActiveConversationId(conversation.id);
    // Màn hình nhỏ: chọn xong thì chuyển sang khung chat.
    setMobileListOpen(false);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-current={isActive ? "true" : undefined}
      className={cn(
        "flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm transition-colors duration-[var(--dur-micro)] [@media(pointer:coarse)]:h-11",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
        isActive
          ? "bg-paper font-semibold text-ink"
          : "hover:bg-board-2",
        !isActive && (highlight ? "font-semibold text-board-type" : "text-board-muted"),
      )}
    >
      <ChatAvatar
        src={user.avatar}
        alt={user.name}
        size="xs"
        online={user.online}
        surface={isActive ? "paper" : "board"}
      />

      <span className="min-w-0 flex-1 truncate">{user.name}</span>

      {user.statusEmoji && (
        <span
          role="img"
          aria-label={user.statusText || "Status"}
          title={user.statusText}
          className="shrink-0 text-sm leading-none"
        >
          {user.statusEmoji}
        </span>
      )}

      {hasDraft && !isActive && (
        <Pencil
          role="img"
          aria-label="Draft"
          className="size-3.5 shrink-0"
        />
      )}

      {muted && (
        <BellOff
          role="img"
          aria-label="Muted"
          className="size-3.5 shrink-0"
        />
      )}

      {hasUnread && (
        <span
          className={cn(
            "fig inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-xs",
            muted
              ? "border border-board-rule text-board-muted"
              : "bg-accent text-accent-ink",
          )}
          aria-label={`${unreadCount} unread`}
        >
          {unreadCount}
        </span>
      )}
    </button>
  );
}
