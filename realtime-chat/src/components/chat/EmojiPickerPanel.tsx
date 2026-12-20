"use client";

import { useState } from "react";

import { EMOJI_GROUPS } from "@/lib/emojis";
import { cn } from "@/lib/utils";

interface EmojiPickerPanelProps {
  onEmojiSelect: (emoji: string) => void;
}

/**
 * Phần ruột của bảng chọn emoji: hàng tab theo nhóm + lưới emoji.
 * Chỉ lo nội dung; khung bao, vị trí và việc đóng/mở do nơi dùng quyết định
 * (ô nhập tin dùng EmojiPickerButton, thả reaction dùng ReactionPickerButton).
 */
export function EmojiPickerPanel({ onEmojiSelect }: EmojiPickerPanelProps) {
  const [activeGroup, setActiveGroup] = useState(0);

  return (
    <>
      <div className="flex overflow-x-auto border-b border-rule [scrollbar-width:none]">
        {EMOJI_GROUPS.map((group, index) => (
          <button
            key={group.name}
            type="button"
            onClick={() => setActiveGroup(index)}
            aria-pressed={activeGroup === index}
            className={cn(
              "h-9 cursor-pointer whitespace-nowrap border-b-2 px-3 text-sm transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
              activeGroup === index
                ? "border-ink font-medium text-ink"
                : "border-transparent text-muted hover:text-ink",
            )}
          >
            {group.name}
          </button>
        ))}
      </div>

      <div className="pane-scroll grid max-h-52 grid-cols-8 gap-0.5 p-2">
        {EMOJI_GROUPS[activeGroup].emojis.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => onEmojiSelect(emoji)}
            title={emoji}
            aria-label={emoji}
            className="flex size-9 cursor-pointer items-center justify-center rounded-md text-xl transition-colors duration-[var(--dur-micro)] hover:bg-paper-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
          >
            {emoji}
          </button>
        ))}
      </div>
    </>
  );
}
