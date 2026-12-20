"use client";

import { Smile } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { EmojiPickerPanel } from "./EmojiPickerPanel";
import { Button } from "@/components/ui/button";

interface EmojiPickerProps {
  onEmojiSelect: (emoji: string) => void;
}

/** Nút mặt cười mở bảng chọn emoji phía trên ô nhập. Esc hoặc bấm ra ngoài để đóng. */
export function EmojiPickerButton({ onEmojiSelect }: EmojiPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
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
          <EmojiPickerPanel onEmojiSelect={onEmojiSelect} />
        </div>
      )}
    </div>
  );
}
