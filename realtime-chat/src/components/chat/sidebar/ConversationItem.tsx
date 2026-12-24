"use client";

import { BellOff, Pencil } from "lucide-react";

import { ChannelIcon } from "@/components/chat/shared/ChannelIcon";
import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import { useDraftStore } from "@/stores/draft.store";
import {
  selectIsMuted,
  useNotificationStore,
} from "@/stores/notification.store";
import { useUiStore } from "@/stores/ui.store";
import type { Conversation } from "@/types/chat";

export function ConversationItem({
  conversation,
}: {
  conversation: Conversation;
}) {
  const { user, unreadCount, unreadMentionCount } = conversation;

  // Trả về boolean trong selector để đổi đoạn chat chỉ vẽ lại dòng cũ và dòng mới.
  const isActive = useChatStore(
    (state) => state.activeConversationId === conversation.id,
  );
  const hasDraft = useDraftStore((state) =>
    Boolean(state.drafts[conversation.id]),
  );
  const muted = useNotificationStore(selectIsMuted(conversation.id));
  const setActiveConversationId = useChatStore(
    (state) => state.setActiveConversationId,
  );
  const setMobileListOpen = useUiStore((state) => state.setMobileListOpen);

  const hasUnread = unreadCount > 0;
  const mentioned = unreadMentionCount > 0;
  const highlight = hasUnread && (!muted || mentioned);

  const handleClick = () => {
    setActiveConversationId(conversation.id);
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
      {user ? (
        <ChatAvatar
          src={user.avatar}
          alt={user.name}
          size="xs"
          online={user.online}
          surface={isActive ? "paper" : "board"}
        />
      ) : (
        <ChannelIcon
          isPrivate={conversation.isPrivate}
          className="size-5 shrink-0 p-0.5"
        />
      )}

      <span className="min-w-0 flex-1 truncate">{conversation.name}</span>

      {user?.statusEmoji && (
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
            muted && !mentioned
              ? "border border-board-rule text-board-muted"
              : "bg-accent text-accent-ink",
          )}
          aria-label={
            mentioned
              ? `${unreadMentionCount} mentions, ${unreadCount} unread`
              : `${unreadCount} unread`
          }
        >
          {mentioned ? `@${unreadMentionCount}` : unreadCount}
        </span>
      )}
    </button>
  );
}
