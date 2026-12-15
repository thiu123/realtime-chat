"use client";

import { ChevronDown, Inbox, Plus, Search } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { ContactsModal } from "./ContactsModal";
import { ConversationItem } from "./ConversationItem";
import { useStartChat } from "@/hooks/useStartChat";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import type { Conversation } from "@/types/chat";

/** Lọc theo ô tìm kiếm ở thanh trên + chế độ chỉ xem tin chưa đọc. */
function filterConversations(
  conversations: Conversation[],
  keyword: string,
  unreadOnly: boolean,
): Conversation[] {
  const normalized = keyword.trim().toLowerCase();

  return conversations.filter((conversation) => {
    const matchesKeyword =
      !normalized ||
      conversation.user.name.toLowerCase().includes(normalized) ||
      conversation.lastMessage.toLowerCase().includes(normalized);

    return matchesKeyword && (!unreadOnly || (conversation.unreadCount ?? 0) > 0);
  });
}

interface SectionProps {
  title: string;
  /** Nút nhỏ ở bên phải tiêu đề mục (ví dụ "+"). */
  action?: ReactNode;
  children: ReactNode;
}

/** Một mục thu gọn được của sidebar, kiểu "Channels" / "Direct messages" của Slack. */
function Section({ title, action, children }: SectionProps) {
  const [open, setOpen] = useState(true);

  return (
    <section>
      <div className="flex items-center justify-between pr-1">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-sm font-medium text-board-muted transition-colors duration-[var(--dur-micro)] hover:bg-board-2 hover:text-board-type focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [@media(pointer:coarse)]:h-11"
        >
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 transition-transform duration-[var(--dur-micro)]",
              !open && "-rotate-90",
            )}
          />
          {title}
        </button>
        {action}
      </div>

      {open && <div className="mt-0.5">{children}</div>}
    </section>
  );
}

interface AppSidebarProps {
  /** Gọi sau khi chọn một cuộc trò chuyện (màn hình nhỏ dùng để đóng sidebar). */
  onConversationOpen?: () => void;
}

/** Cột trái: mục Unreads, Channels (chưa có) và Direct messages. */
export function AppSidebar({ onConversationOpen }: AppSidebarProps) {
  const [unreadOnly, setUnreadOnly] = useState(false);

  const conversations = useChatStore((state) => state.conversations);
  const keyword = useChatStore((state) => state.searchKeyword);
  const activeConversationId = useChatStore(
    (state) => state.activeConversationId,
  );
  const setActiveConversationId = useChatStore(
    (state) => state.setActiveConversationId,
  );

  const visibleConversations = useMemo(
    () => filterConversations(conversations, keyword, unreadOnly),
    [conversations, keyword, unreadOnly],
  );

  const unreadCount = conversations.filter(
    (conversation) => (conversation.unreadCount ?? 0) > 0,
  ).length;

  const openConversation = (conversationId: string) => {
    setActiveConversationId(conversationId);
    onConversationOpen?.();
  };

  const handleStartChat = useStartChat(onConversationOpen);

  const emptyMessage = (() => {
    if (conversations.length === 0) return "No direct messages yet.";
    if (unreadOnly && !keyword.trim()) return "You’re all caught up.";
    return `Nothing matches “${keyword.trim()}”.`;
  })();

  return (
    <nav
      aria-label="Conversations"
      className="flex h-full w-full flex-col bg-board text-board-type"
    >
      <div className="pane-scroll flex-1 space-y-3 px-3 py-3">
        <button
          type="button"
          onClick={() => setUnreadOnly((value) => !value)}
          aria-pressed={unreadOnly}
          className={cn(
            "flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-sm transition-colors duration-[var(--dur-micro)] [@media(pointer:coarse)]:h-11",
            "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
            unreadOnly
              ? "bg-paper font-semibold text-ink"
              : "text-board-muted hover:bg-board-2 hover:text-board-type",
          )}
        >
          <Inbox aria-hidden="true" className="size-4" />
          <span className="flex-1 text-left">Unreads</span>
          {unreadCount > 0 && (
            <span className="fig inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs text-accent-ink">
              {unreadCount}
            </span>
          )}
        </button>

        <Section
          title="Channels"
          action={
            <button
              type="button"
              disabled
              title="Channels are coming soon"
              aria-label="Add a channel (coming soon)"
              className="flex size-6 cursor-not-allowed items-center justify-center rounded-md text-board-muted opacity-55"
            >
              <Plus className="size-4" />
            </button>
          }
        >
          <p className="px-2 py-1 text-sm text-board-muted">
            Channels aren’t available yet. Direct messages work today.
          </p>
        </Section>

        <Section title="Direct messages" action={<ContactsModal onSelectUser={handleStartChat} />}>
          {visibleConversations.length === 0 ? (
            <div className="space-y-2 px-2 py-1">
              <p className="text-sm text-board-muted">
                {emptyMessage}
              </p>
              {conversations.length === 0 && (
                <ContactsModal
                  onSelectUser={handleStartChat}
                  trigger={
                    <button
                      type="button"
                      className="flex h-8 cursor-pointer items-center gap-2 rounded-md bg-board-2 px-3 text-sm font-medium text-board-type transition-colors duration-[var(--dur-micro)] hover:bg-board-3 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <Search aria-hidden="true" className="size-4" />
                      Find someone to message
                    </button>
                  }
                />
              )}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {visibleConversations.map((conversation) => (
                <li key={conversation.id}>
                  <ConversationItem
                    conversation={conversation}
                    isActive={conversation.id === activeConversationId}
                    onClick={() => openConversation(conversation.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </nav>
  );
}
