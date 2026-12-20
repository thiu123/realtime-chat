"use client";

import { format } from "date-fns";

import { Button } from "@/components/ui/button";
import { getSnippetText } from "@/lib/chat-mappers";
import type { MessageSnippet } from "@/types/chat";

interface SnippetListItemProps {
  snippet: MessageSnippet;
  /** Dòng nhỏ phía dưới, ví dụ "in Direct message with Lan". */
  subtitle?: string;
  /** Bấm vào dòng: thường là nhảy tới tin đó. */
  onOpen: () => void;
  removeLabel: string;
  onRemove: () => void;
}

/**
 * Một dòng trong danh sách tin ở hộp thoại (tin đã ghim, tin đã lưu): người gửi, giờ, vài dòng
 * nội dung, và nút bỏ ghim / bỏ lưu. Khối dùng chung nên nhận props như thẻ HTML.
 */
export function SnippetListItem({
  snippet,
  subtitle,
  onOpen,
  removeLabel,
  onRemove,
}: SnippetListItemProps) {
  const date = new Date(snippet.timestamp);

  return (
    <li className="flex items-start gap-2 rounded-input border border-rule p-3">
      <button
        type="button"
        onClick={onOpen}
        className="min-w-0 flex-1 cursor-pointer rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span className="flex items-baseline gap-2">
          <span className="truncate font-semibold text-ink">
            {snippet.senderName}
          </span>
          {!isNaN(date.getTime()) && (
            <time dateTime={snippet.timestamp} className="fig shrink-0 text-xs text-muted">
              {format(date, "MMM d, HH:mm")}
            </time>
          )}
        </span>

        <span className="mt-0.5 line-clamp-3 block text-sm break-words whitespace-pre-wrap text-print">
          {getSnippetText(snippet)}
        </span>

        {subtitle && (
          <span className="mt-1 block truncate text-xs text-muted">{subtitle}</span>
        )}
      </button>

      <Button variant="ghost" size="sm" onClick={onRemove} className="shrink-0">
        {removeLabel}
      </Button>
    </li>
  );
}
