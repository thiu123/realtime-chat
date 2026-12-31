"use client";

import { format } from "date-fns";

import { HighlightedText } from "@/components/chat/shared/HighlightedText";
import { jumpToMessage } from "@/hooks/useJumpToMessage";
import { useMessageSearch } from "@/hooks/useMessageSearch";
import { getSnippetText } from "@/lib/chat-mappers";
import { makeSnippet } from "@/lib/search";
import { useChatStore } from "@/stores/chat.store";
import type { MessageSnippet } from "@/types/chat";

function MessageSearchResultItem({ result }: { result: MessageSnippet }) {
  const keyword = useChatStore((state) => state.searchKeyword);
  // Chuỗi nguyên thuỷ nên selector an toàn.
  const partner = useChatStore((state) => {
    const source = state.conversations.find(
      (conversation) => conversation.id === result.conversationId,
    );
    if (!source) return "";

    return source.type === "channel" ? `#${source.name}` : source.name;
  });

  const date = new Date(result.timestamp);

  return (
    <button
      type="button"
      onClick={() =>
        jumpToMessage(result.conversationId, result.id, result.threadId)
      }
      className="flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-2 py-1.5 text-left text-sm transition-colors duration-[var(--dur-micro)] hover:bg-board-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
    >
      <span className="flex items-baseline justify-between gap-2 text-xs text-board-muted">
        <span className="truncate">{partner}</span>
        {!isNaN(date.getTime()) && (
          <time dateTime={result.timestamp} className="fig shrink-0">
            {format(date, "MMM d")}
          </time>
        )}
      </span>

      <span className="line-clamp-2 break-words text-board-type">
        <span className="font-medium">{result.senderName}: </span>
        <HighlightedText
          text={makeSnippet(getSnippetText(result), keyword)}
          keyword={keyword}
        />
      </span>
    </button>
  );
}

export function MessageSearchResults() {
  const { query, results, loading, error, hasMore, more, loadMore } =
    useMessageSearch();

  if (!query) return null;

  if (loading) {
    return (
      <p role="status" className="px-2 py-1 text-sm text-board-muted">
        Searching…
      </p>
    );
  }

  if (error) {
    return (
      <p role="alert" className="px-2 py-1 text-sm text-board-muted">
        Couldn’t search messages. Edit your search to try again.
      </p>
    );
  }

  if (results.length === 0) {
    return (
      <p className="px-2 py-1 text-sm text-board-muted">
        No messages contain “{query}”.
      </p>
    );
  }

  return (
    <ul className="space-y-0.5">
      {results.map((result) => (
        <li key={result.id}>
          <MessageSearchResultItem result={result} />
        </li>
      ))}

      {hasMore && (
        <li>
          {more === "error" && (
            <p role="alert" className="px-2 py-1 text-sm text-board-muted">
              Couldn’t load more results.
            </p>
          )}
          <button
            type="button"
            disabled={more === "loading"}
            onClick={() => void loadMore()}
            className="w-full cursor-pointer rounded-md px-2 py-1.5 text-sm font-medium text-board-type transition-colors duration-[var(--dur-micro)] hover:bg-board-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-55"
          >
            {more === "loading" ? "Loading…" : "Load more"}
          </button>
        </li>
      )}
    </ul>
  );
}
