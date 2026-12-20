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
        const messages = await searchMessages(query, {
          signal: controller.signal,
        });
        setOutcome({
          query,
          results: messages.map(toMessageSnippet),
          error: false,
        });
      } catch (caught) {
        // Request bị huỷ vì người dùng gõ tiếp: không phải lỗi.
        if (controller.signal.aborted) return;

        console.error("Tìm tin nhắn thất bại:", caught);
        setOutcome({ query, results: [], error: true });
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const isCurrent = outcome?.query === query;

  return {
    query,
    results: isCurrent ? outcome.results : [],
    error: isCurrent ? outcome.error : false,
    loading: Boolean(query) && !isCurrent,
  };
}
