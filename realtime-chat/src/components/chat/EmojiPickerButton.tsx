"use client";

import { Smile } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { EMOJI_GROUPS } from "@/lib/emojis";
import { cn } from "@/lib/utils";

interface EmojiPickerProps {
  onEmojiSelect: (emoji: string) => void;
}

/** Nút mặt cười mở bảng chọn emoji phía trên ô nhập. Esc hoặc bấm ra ngoài để đóng. */
export function EmojiPickerButton({ onEmojiSelect }: EmojiPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeGroup, setActiveGroup] = useState(0);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsOpen(false);
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={pickerRef}>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label="Add an emoji"
        title="Add an emoji"
        className="[@media(pointer:coarse)]:size-11"
      >
        <Smile />
      </Button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Emoji picker"
          className="absolute bottom-full left-0 z-[var(--z-dropdown)] mb-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-card border border-rule bg-cotton shadow-[var(--cast-stock)]"
        >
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
        </div>
      )}
    </div>
  );
}
