"use client";

import { useEffect, useState } from "react";

import { toMessageSnippet } from "@/lib/chat-mappers";
import { normalizeSearchKeyword } from "@/lib/search";
import { searchMessages } from "@/services/chat.service";
import { useChatStore } from "@/stores/chat.store";
import type { MessageSnippet } from "@/types/chat";

const DEBOUNCE_MS = 300;

interface SearchOutcome {
  query: string;
  results: MessageSnippet[];
  error: boolean;
  hasMore: boolean;
  more: "idle" | "loading" | "error";
}

// Gõ tiếp thì huỷ request cũ và bỏ kết quả của nó để kết quả cũ về muộn không ghi đè kết quả mới. "Đang tìm" suy ra từ việc kết quả đang giữ chưa phải của từ khoá hiện tại, nên không gọi setState trực tiếp trong effect.
export function useMessageSearch() {
  const keyword = useChatStore((state) => state.searchKeyword);
  const query = normalizeSearchKeyword(keyword);

  const [outcome, setOutcome] = useState<SearchOutcome | null>(null);

  useEffect(() => {
    if (!query) return;

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const { messages, hasMore } = await searchMessages(query, {
          signal: controller.signal,
        });
        setOutcome({
          query,
          results: messages.map(toMessageSnippet),
          error: false,
          hasMore,
          more: "idle",
        });
      } catch (caught) {
        // Request bị huỷ vì người dùng gõ tiếp: không phải lỗi.
        if (controller.signal.aborted) return;

        console.error("Tìm tin nhắn thất bại:", caught);
        setOutcome({
          query,
          results: [],
          error: true,
          hasMore: false,
          more: "idle",
        });
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const isCurrent = outcome?.query === query;

  const loadMore = async () => {
    // Đã gõ từ khoá khác trong lúc chờ thì bỏ trang này.
    const update = (change: (current: SearchOutcome) => SearchOutcome) =>
      setOutcome((current) =>
        current?.query === query ? change(current) : current,
      );

    update((current) => ({ ...current, more: "loading" }));
    try {
      const page = await searchMessages(query, {
        before: outcome?.results.at(-1)?.id,
      });
      update((current) => {
        const known = new Set(current.results.map(({ id }) => id));
        const added = page.messages.filter(({ id }) => !known.has(id));
        return {
          ...current,
          results: [...current.results, ...added.map(toMessageSnippet)],
          hasMore: page.hasMore,
          more: "idle",
        };
      });
    } catch (caught) {
      console.error("Tải thêm kết quả thất bại:", caught);
      update((current) => ({ ...current, more: "error" }));
    }
  };

  return {
    query,
    loadMore,
    hasMore: isCurrent && outcome.hasMore,
    more: isCurrent ? outcome.more : "idle",
    results: isCurrent ? outcome.results : [],
    error: isCurrent ? outcome.error : false,
    loading: Boolean(query) && !isCurrent,
  };
}
