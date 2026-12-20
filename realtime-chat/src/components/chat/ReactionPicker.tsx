"use client";

import { useState, type ReactNode } from "react";

import { EmojiPickerPanel } from "./EmojiPickerPanel";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { toggleReaction } from "@/hooks/useChatActions";

/**
 * Bảng chọn emoji đầy đủ để thả reaction vào một tin nhắn.
 * Chọn xong thì đóng; Esc hoặc bấm ra ngoài cũng đóng.
 *
 * Nút mở bảng do nơi dùng tự vẽ (truyền vào làm children), vì thanh công cụ và hàng chip
 * cần hai kiểu nút khác nhau. Nút đó phải là MỘT phần tử nhận được ref (button, `<Button>`).
 */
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
