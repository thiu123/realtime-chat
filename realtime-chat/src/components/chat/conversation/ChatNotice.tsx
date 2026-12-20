"use client";

import { X } from "lucide-react";
import { useEffect } from "react";

import { useUiStore } from "@/stores/ui.store";

const NOTICE_MS = 5000;

export function ChatNotice() {
  const notice = useUiStore((state) => state.notice);
  const clearNotice = useUiStore((state) => state.clearNotice);

  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(clearNotice, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice, clearNotice]);

  if (!notice) return null;

  return (
    <div
      role="status"
      className="flex shrink-0 items-center justify-between gap-3 border-b border-rule bg-paper-2 px-5 py-2 text-sm text-ink"
    >
      <p className="min-w-0">{notice}</p>
      <button
        type="button"
        onClick={clearNotice}
        aria-label="Dismiss"
        className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-focus [@media(pointer:coarse)]:size-11"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
