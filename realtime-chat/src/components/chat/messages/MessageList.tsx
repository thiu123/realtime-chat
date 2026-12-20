"use client";

import { AlertCircle, Loader2 } from "lucide-react";
import { useRef } from "react";

import { ChannelIcon } from "@/components/chat/shared/ChannelIcon";
import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
import { MessageRow } from "./MessageRow";
import { Button } from "@/components/ui/button";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { useJumpToMessage } from "@/hooks/useJumpToMessage";
import { useOlderMessages } from "@/hooks/useOlderMessages";
import { useStickToBottom } from "@/hooks/useStickToBottom";
import { layoutMessages } from "@/lib/message-layout";
import { useChatStore } from "@/stores/chat.store";

function DateSeparator({ label }: { label: string }) {
  return (
    <div className="relative my-3 flex items-center px-5">
      <div className="h-px flex-1 bg-rule" />
      <span className="mx-3 rounded-full border border-rule bg-cotton px-3 py-0.5 text-xs font-medium text-ink-2">
        {label}
      </span>
      <div className="h-px flex-1 bg-rule" />
    </div>
  );
}

function MessageSkeleton() {
  return (
    <div role="status" aria-label="Loading messages" className="space-y-5 px-5 py-6">
      {[72, 48, 88, 36].map((width, index) => (
        <div key={index} className="flex animate-pulse gap-3">
          <div className="size-9 shrink-0 rounded-card bg-paper-3" />
          <div className="flex-1 space-y-2 pt-0.5">
            <div className="h-3.5 w-28 rounded bg-paper-3" />
            <div className="h-3.5 rounded bg-paper-2" style={{ width: `${width}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function ConversationIntro() {
  const { other, conversation } = useChatParticipants();
  if (!conversation) return null;

  if (!other) {
    return (
      <div className="px-5 pt-8 pb-4">
        <ChannelIcon
          isPrivate={conversation.isPrivate}
          className="size-8 text-ink-2"
        />
        <h2 className="mt-3 max-w-none text-xl">#{conversation.name}</h2>
        <p className="mt-1 text-sm text-muted">
          {conversation.description ||
            `This is the start of the #${conversation.name} channel.`}
        </p>
      </div>
    );
  }

  return (
    <div className="px-5 pt-8 pb-4">
      <ChatAvatar src={other.avatar} alt={other.name} size="lg" />
      <h2 className="mt-3 max-w-none text-xl">{other.name}</h2>
      <p className="mt-1 text-sm text-muted">
        This is the start of your direct message history with{" "}
        <span className="font-medium text-ink-2">{other.name}</span>.
      </p>
    </div>
  );
}

/** Luôn cao bằng nhau dù đang tải, lỗi hay rảnh, nếu không danh sách nhảy lên nhảy xuống. */
function OlderMessagesSlot({ onRetry }: { onRetry: () => void }) {
  const loading = useChatStore((state) => state.loadingOlder);
  const error = useChatStore((state) => state.olderError);

  return (
    <div className="flex h-12 items-center justify-center text-sm text-muted">
      {loading ? (
        <span role="status" className="flex items-center gap-2">
          <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          Loading older messages…
        </span>
      ) : error ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Couldn’t load older messages. Try again
        </Button>
      ) : null}
    </div>
  );
}

function LoadError() {
  const retryMessages = useChatStore((state) => state.retryMessages);

  return (
    <div role="alert" className="mx-5 my-6 flex items-start gap-3 rounded-card border border-rule-2 bg-cotton p-4">
      <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-error" />
      <div className="space-y-2">
        <p className="font-medium text-ink">Couldn’t load this conversation.</p>
        <p className="text-sm text-muted">
          Check your connection, then try again.
        </p>
        <Button variant="outline" size="sm" onClick={retryMessages}>
          Try again
        </Button>
      </div>
    </div>
  );
}

export function MessageList() {
  const scrollRef = useRef<HTMLDivElement>(null);

  const messages = useChatStore((state) => state.messages);
  const loading = useChatStore((state) => state.messagesLoading);
  const error = useChatStore((state) => state.messagesError);
  const hasMore = useChatStore((state) => state.hasMoreMessages);
  const { me, conversation } = useChatParticipants();

  const { loadOlder, loadIfNearTop } = useOlderMessages(scrollRef);
  const { bottomRef, updateStickiness } = useStickToBottom(scrollRef);
  useJumpToMessage();

  if (!me || !conversation) return null;

  const groups = layoutMessages(messages, me.id);

  return (
    <div
      ref={scrollRef}
      onScroll={() => {
        loadIfNearTop();
        updateStickiness();
      }}
      className="pane-scroll min-h-0 flex-1"
    >
      {hasMore ? (
        <OlderMessagesSlot onRetry={() => void loadOlder()} />
      ) : (
        <ConversationIntro />
      )}

      {loading ? (
        <MessageSkeleton />
      ) : error ? (
        <LoadError />
      ) : groups.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted">
          No messages yet. Say hello below.
        </p>
      ) : (
        groups.map(({ label, items }) => (
          <section key={label} aria-label={label}>
            <DateSeparator label={label} />

            {items.map((item) => (
              <MessageRow key={item.message.id} item={item} />
            ))}
          </section>
        ))
      )}

      <div ref={bottomRef} className="h-4" />
    </div>
  );
}
