"use client";

import { Bookmark, ChevronDown, Inbox, MessagesSquare, Search } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { ChannelsMenu } from "./ChannelsMenu";
import { ContactsModal } from "@/components/chat/dialogs/ContactsModal";
import { ConversationItem } from "./ConversationItem";
import { MessageSearchResults } from "./MessageSearchResults";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import { useNotificationStore } from "@/stores/notification.store";
import { useSavedStore } from "@/stores/saved.store";
import { useUiStore } from "@/stores/ui.store";
import type { Conversation } from "@/types/chat";

function filterConversations(
  conversations: Conversation[],
  keyword: string,
  unreadOnly: boolean,
): Conversation[] {
  const normalized = keyword.trim().toLowerCase();

  return conversations.filter((conversation) => {
    const matchesKeyword =
      !normalized ||
      conversation.name.toLowerCase().includes(normalized) ||
      conversation.lastMessage.toLowerCase().includes(normalized);

    return matchesKeyword && (!unreadOnly || conversation.unreadCount > 0);
  });
}

interface SectionProps {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}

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

export function AppSidebar() {
  const [unreadOnly, setUnreadOnly] = useState(false);

  const conversations = useChatStore((state) => state.conversations);
  const keyword = useChatStore((state) => state.searchKeyword);
  const savedCount = useSavedStore((state) => state.items.length);
  const setSavedDialogOpen = useUiStore((state) => state.setSavedDialogOpen);
  const setThreadsDialogOpen = useUiStore(
    (state) => state.setThreadsDialogOpen,
  );

  const setBrowseChannelsOpen = useUiStore(
    (state) => state.setBrowseChannelsOpen,
  );

  const { channels, directs } = useMemo(() => {
    const visible = filterConversations(conversations, keyword, unreadOnly);

    return {
      channels: visible
        .filter((conversation) => conversation.type === "channel")
        .sort((a, b) => a.name.localeCompare(b.name)),
      directs: visible.filter((conversation) => conversation.type === "direct"),
    };
  }, [conversations, keyword, unreadOnly]);

  const hasChannels = conversations.some(
    (conversation) => conversation.type === "channel",
  );
  const hasDirects = conversations.some(
    (conversation) => conversation.type === "direct",
  );

  // Chat tắt thông báo không tính vào số Unreads nhưng vẫn hiện khi bấm Unreads để không bỏ sót tin.
  const mutedConversations = useNotificationStore(
    (state) => state.mutedConversations,
  );
  const unreadCount = conversations.filter(
    (conversation) =>
      conversation.unreadCount > 0 &&
      (!mutedConversations[conversation.id] ||
        conversation.unreadMentionCount > 0),
  ).length;

  const filteredEmptyMessage =
    unreadOnly && !keyword.trim()
      ? "You’re all caught up."
      : `Nothing matches “${keyword.trim()}”.`;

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

        <button
          type="button"
          onClick={() => setThreadsDialogOpen(true)}
          className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-sm text-board-muted transition-colors duration-[var(--dur-micro)] hover:bg-board-2 hover:text-board-type focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [@media(pointer:coarse)]:h-11"
        >
          <MessagesSquare aria-hidden="true" className="size-4" />
          <span className="flex-1 text-left">Threads</span>
        </button>

        <button
          type="button"
          onClick={() => setSavedDialogOpen(true)}
          className="flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-sm text-board-muted transition-colors duration-[var(--dur-micro)] hover:bg-board-2 hover:text-board-type focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent [@media(pointer:coarse)]:h-11"
        >
          <Bookmark aria-hidden="true" className="size-4" />
          <span className="flex-1 text-left">Saved items</span>
          {savedCount > 0 && <span className="fig text-xs">{savedCount}</span>}
        </button>

        <Section title="Channels" action={<ChannelsMenu />}>
          {channels.length === 0 ? (
            <div className="space-y-2 px-2 py-1">
              <p className="text-sm text-board-muted">
                {hasChannels
                  ? filteredEmptyMessage
                  : "You haven’t joined any channels."}
              </p>
              {!hasChannels && (
                <button
                  type="button"
                  onClick={() => setBrowseChannelsOpen(true)}
                  className="flex h-8 cursor-pointer items-center gap-2 rounded-md bg-board-2 px-3 text-sm font-medium text-board-type transition-colors duration-[var(--dur-micro)] hover:bg-board-3 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Search aria-hidden="true" className="size-4" />
                  Browse channels
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {channels.map((conversation) => (
                <li key={conversation.id}>
                  <ConversationItem conversation={conversation} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Direct messages" action={<ContactsModal />}>
          {directs.length === 0 ? (
            <div className="space-y-2 px-2 py-1">
              <p className="text-sm text-board-muted">
                {hasDirects ? filteredEmptyMessage : "No direct messages yet."}
              </p>
              {!hasDirects && (
                <ContactsModal>
                  <button
                    type="button"
                    className="flex h-8 cursor-pointer items-center gap-2 rounded-md bg-board-2 px-3 text-sm font-medium text-board-type transition-colors duration-[var(--dur-micro)] hover:bg-board-3 focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <Search aria-hidden="true" className="size-4" />
                    Find someone to message
                  </button>
                </ContactsModal>
              )}
            </div>
          ) : (
            <ul className="space-y-0.5">
              {directs.map((conversation) => (
                <li key={conversation.id}>
                  <ConversationItem conversation={conversation} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        {keyword.trim() && (
          <Section title="Messages">
            <MessageSearchResults />
          </Section>
        )}
      </div>
    </nav>
  );
}
