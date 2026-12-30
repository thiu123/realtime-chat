"use client";

import { Loader2, X } from "lucide-react";
import { useMemo, useRef } from "react";

import { MessageInput } from "@/components/chat/composer/MessageInput";
import { DateSeparator } from "@/components/chat/messages/DateSeparator";
import { MessageRow } from "@/components/chat/messages/MessageRow";
import { Button } from "@/components/ui/button";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { useStickToBottom } from "@/hooks/useStickToBottom";
import { useThread } from "@/hooks/useThread";
import { formatReplyCount, layoutMessages } from "@/lib/message-layout";
import { useChatStore } from "@/stores/chat.store";

function ThreadHeader() {
  const { conversation, isChannel } = useChatParticipants();
  const closeThread = useChatStore((state) => state.closeThread);

  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-rule pr-3 pl-5">
      <div className="min-w-0">
        <h2 className="text-lg leading-tight">Thread</h2>
        <p className="truncate text-xs text-muted">
          {isChannel ? `#${conversation?.name}` : conversation?.name}
        </p>
      </div>
      <Button
        variant="ghost"
        size="icon"
        onClick={closeThread}
        aria-label="Close thread"
        title="Close thread"
        className="[@media(pointer:coarse)]:size-11"
      >
        <X />
      </Button>
    </div>
  );
}

export function ThreadPanel() {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { me } = useChatParticipants();

  const rootId = useChatStore((state) => state.threadRootId);
  const messages = useChatStore((state) => state.threadMessages);
  const loading = useChatStore((state) => state.threadLoading);
  const error = useChatStore((state) => state.threadError);

  const { retry } = useThread();

  const root = messages.find((message) => message.id === rootId);
  const replies = useMemo(
    () => messages.filter((message) => message.id !== rootId),
    [messages, rootId],
  );
  const { bottomRef, updateStickiness } = useStickToBottom(scrollRef, replies);

  if (!me || !rootId) return null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper">
      <ThreadHeader />

      <div
        ref={scrollRef}
        onScroll={updateStickiness}
        className="pane-scroll min-h-0 flex-1 pt-2"
      >
        {root && (
          <MessageRow
            item={{ message: root, compact: false, isThreadRoot: true }}
          />
        )}

        {loading ? (
          <p
            role="status"
            className="flex items-center gap-2 px-5 py-4 text-sm text-muted"
          >
            <Loader2
              aria-hidden="true"
              className="size-4 motion-safe:animate-spin"
            />
            Loading replies…
          </p>
        ) : error ? (
          <div role="alert" className="space-y-2 px-5 py-4 text-sm text-ink">
            <p>Couldn’t load this thread. It may have been deleted.</p>
            <Button variant="outline" size="sm" onClick={() => void retry()}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            <p className="mx-5 mt-3 border-t border-rule pt-2 text-xs text-muted">
              {replies.length > 0
                ? formatReplyCount(replies.length)
                : "No replies yet. Start the thread below."}
            </p>

            {layoutMessages(replies, me.id).map(({ label, items }) => (
              <section key={label} aria-label={label}>
                <DateSeparator label={label} />
                {items.map(({ message, compact }) => (
                  // Không truyền status: dấu Sent / Seen chỉ dành cho khung chính.
                  <MessageRow key={message.id} item={{ message, compact }} />
                ))}
              </section>
            ))}
          </>
        )}

        <div ref={bottomRef} className="h-4" />
      </div>

      {root && !error && <MessageInput threadId={rootId} />}
    </div>
  );
}
