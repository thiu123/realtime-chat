"use client";

import { Menu, MessageSquare, Search, X } from "lucide-react";
import { useEffect, useRef } from "react";

import { CurrentUserMenu } from "./CurrentUserMenu";
import { useChatStore } from "@/stores/chat.store";
import { useUiStore } from "@/stores/ui.store";

/**
 * Thanh trên cùng: tên ứng dụng, ô tìm kiếm ở giữa và menu tài khoản.
 * Ctrl+K hoặc ⌘K đưa con trỏ vào ô tìm kiếm.
 */
export function TopBar() {
  const inputRef = useRef<HTMLInputElement>(null);
  const keyword = useChatStore((state) => state.searchKeyword);
  const setKeyword = useChatStore((state) => state.setSearchKeyword);
  // Màn hình nhỏ chỉ hiện một cột: nút menu bật/tắt danh sách chat, còn focus vào ô tìm kiếm
  // thì chuyển sang danh sách chat để thấy kết quả lọc.
  const toggleMobileList = useUiStore((state) => state.toggleMobileList);
  const setMobileListOpen = useUiStore((state) => state.setMobileListOpen);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 bg-board-deep px-2 text-board-type lg:gap-4 lg:px-3">
      <div className="flex items-center gap-1 lg:w-56">
        <button
          type="button"
          onClick={toggleMobileList}
          aria-label="Open conversations"
          className="flex size-9 cursor-pointer items-center justify-center rounded-md text-board-muted transition-colors duration-[var(--dur-micro)] hover:bg-board-2 hover:text-board-type focus-visible:outline-2 focus-visible:outline-accent lg:hidden"
        >
          <Menu className="size-5" />
        </button>

        <div className="flex items-center gap-2 px-1">
          <MessageSquare aria-hidden="true" className="size-5" strokeWidth={1.75} />
          <span className="hidden font-display text-lg font-semibold tracking-[var(--tracking-display)] sm:inline">
            NexusChat
          </span>
        </div>
      </div>

      <div className="relative mx-auto min-w-0 flex-1 lg:max-w-xl">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-board-muted"
        />
        <input
          ref={inputRef}
          type="search"
          name="conversation-search"
          autoComplete="off"
          aria-label="Search messages and people"
          aria-keyshortcuts="Control+K Meta+K"
          // Ghi phím tắt ngay trong gợi ý, không thì người dùng không biết là có.
          placeholder="Search messages and people (Ctrl+K)"
          value={keyword}
          onFocus={() => setMobileListOpen(true)}
          onChange={(event) => setKeyword(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setKeyword("");
              event.currentTarget.blur();
            }
          }}
          className="h-8 w-full rounded-md border border-board-rule bg-board-2 pr-8 pl-9 text-sm text-board-type transition-colors duration-[var(--dur-micro)] placeholder:text-board-muted hover:bg-board-3 focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-search-cancel-button]:hidden"
        />

        {keyword && (
          <button
            type="button"
            onClick={() => {
              setKeyword("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute top-1/2 right-1 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-board-muted hover:text-board-type focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      <div className="flex justify-end lg:w-56">
        <CurrentUserMenu />
      </div>
    </header>
  );
}
