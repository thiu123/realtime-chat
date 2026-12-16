import { ChatAvatar } from "./ChatAvatar";
import { cn } from "@/lib/utils";
import type { Conversation } from "@/types/chat";

interface ConversationItemProps {
  conversation: Conversation;
  isActive: boolean;
  onClick: () => void;
}

/**
 * Một dòng trong mục "Direct messages" của sidebar: avatar nhỏ, tên, số tin chưa đọc.
 * Có tin chưa đọc thì tên đậm và sáng hơn, giống Slack.
 */
export function ConversationItem({
  conversation,
  isActive,
  onClick,
}: ConversationItemProps) {
  const { user, unreadCount } = conversation;
  const hasUnread = unreadCount > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={isActive ? "true" : undefined}
      className={cn(
        "flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm transition-colors duration-[var(--dur-micro)] [@media(pointer:coarse)]:h-11",
        "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
        isActive
          ? "bg-paper font-semibold text-ink"
          : "hover:bg-board-2",
        !isActive && (hasUnread ? "font-semibold text-board-type" : "text-board-muted"),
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

      {hasUnread && (
        <span
          className="fig inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-accent px-1.5 text-xs text-accent-ink"
          aria-label={`${unreadCount} unread`}
        >
          {unreadCount}
        </span>
      )}
    </button>
  );
}
