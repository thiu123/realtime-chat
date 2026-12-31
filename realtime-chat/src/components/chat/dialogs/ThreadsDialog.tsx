"use client";

import { MessagesSquare } from "lucide-react";
import { useEffect, useState } from "react";

import { EmptyState } from "@/components/chat/shared/EmptyState";
import { SnippetListItem } from "@/components/chat/shared/SnippetListItem";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form-error";
import { openThread } from "@/hooks/useThread";
import { toMessageSnippet } from "@/lib/chat-mappers";
import { getErrorMessage } from "@/lib/errors";
import { formatLastReply, formatReplyCount } from "@/lib/message-layout";
import { getJoinedThreads } from "@/services/chat.service";
import { useChatStore } from "@/stores/chat.store";
import { useUiStore } from "@/stores/ui.store";
import type { ApiMessage } from "@/types/api";

// Tách riêng vì Radix chỉ gắn nội dung khi mở: mỗi lần mở lại danh sách được tải mới.
function ThreadList() {
  const conversations = useChatStore((state) => state.conversations);
  const [threads, setThreads] = useState<ApiMessage[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    getJoinedThreads()
      .then((result) => {
        if (cancelled) return;
        setThreads(result.threads);
        setHasMore(result.hasMore);
      })
      .catch((caught) => {
        if (cancelled) return;
        setError(getErrorMessage(caught, "Couldn’t load threads. Try again."));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    setError("");

    try {
      const result = await getJoinedThreads(
        threads?.at(-1)?.thread?.lastReplyAt,
      );
      setThreads((current) => [...(current ?? []), ...result.threads]);
      setHasMore(result.hasMore);
    } catch (caught) {
      setError(getErrorMessage(caught, "Couldn’t load threads. Try again."));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleOpen = (root: ApiMessage) => {
    const ui = useUiStore.getState();
    ui.setThreadsDialogOpen(false);
    ui.setMobileListOpen(false);

    // Mở thread SAU khi đổi đoạn chat, vì đổi đoạn chat sẽ đóng thread đang mở.
    useChatStore.getState().setActiveConversationId(root.conversationId);
    openThread(root.id);
  };

  const describe = ({ conversationId, thread }: ApiMessage) => {
    const source = conversations.find(({ id }) => id === conversationId);
    const place = source?.type === "channel" ? `#${source.name}` : source?.name;

    return [
      place,
      thread && formatReplyCount(thread.replyCount),
      thread && `Last reply ${formatLastReply(thread.lastReplyAt)}`,
    ]
      .filter(Boolean)
      .join(" · ");
  };

  if (threads === null) {
    if (error) return <FormError message={error} />;

    return (
      <p role="status" className="py-4 text-sm text-muted">
        Loading threads…
      </p>
    );
  }

  if (threads.length === 0) {
    return (
      <EmptyState
        icon={MessagesSquare}
        title="No threads yet"
        description="Threads you start or reply to will show up here."
      />
    );
  }

  return (
    <div className="max-h-[60vh] space-y-2 overflow-y-auto">
      <ul className="space-y-2">
        {threads.map((root) => (
          <SnippetListItem
            key={root.id}
            snippet={toMessageSnippet(root)}
            subtitle={describe(root)}
            onOpen={() => handleOpen(root)}
          />
        ))}
      </ul>

      {error && <FormError message={error} />}

      {hasMore && (
        <Button
          variant="outline"
          className="w-full"
          disabled={loadingMore}
          onClick={() => void handleLoadMore()}
        >
          {loadingMore ? "Loading…" : "Load more"}
        </Button>
      )}
    </div>
  );
}

export function ThreadsDialog() {
  const open = useUiStore((state) => state.threadsDialogOpen);
  const setOpen = useUiStore((state) => state.setThreadsDialogOpen);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Threads</DialogTitle>
          <DialogDescription>
            Threads you started or replied to, newest reply first.
          </DialogDescription>
        </DialogHeader>

        <ThreadList />
      </DialogContent>
    </Dialog>
  );
}
