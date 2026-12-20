"use client";

import { useState, type ReactNode } from "react";

import { EmojiPickerPanel } from "@/components/chat/shared/EmojiPickerPanel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toggleReaction } from "@/hooks/useChatActions";

/** Children phải là MỘT phần tử nhận được ref (button, `<Button>`). */
export function ReactionPicker({
  messageId,
  children,
}: {
  messageId: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>

      <PopoverContent
        align="end"
        aria-label="Choose a reaction"
        className="w-80 max-w-[calc(100vw-2rem)] overflow-hidden"
      >
        <EmojiPickerPanel
          onEmojiSelect={(emoji) => {
            setOpen(false);
            toggleReaction(messageId, emoji);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
