"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface MessageActionsProps {
  /** Tin nhắn ảnh thì không sửa được nội dung chữ. */
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

/**
 * Thanh công cụ nổi ở góc trên bên phải một tin nhắn của chính mình (rê chuột hoặc Tab vào để thấy).
 * Xoá phải bấm xác nhận ngay tại chỗ vì không hoàn tác được.
 */
export function MessageActions({
  canEdit,
  onEdit,
  onDelete,
}: MessageActionsProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div
      className={cn(
        "pointer-events-none absolute -top-4 right-5 flex items-center gap-0.5 rounded-card border border-rule bg-cotton p-0.5 opacity-0 shadow-card transition-opacity duration-[var(--dur-micro)]",
        "group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100",
        "[@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100",
        confirming && "pointer-events-auto opacity-100",
      )}
    >
      {confirming ? (
        <>
          <span className="px-2 text-sm text-ink">Delete this message?</span>
          <Button
            variant="outline"
            size="sm"
            autoFocus
            onClick={() => setConfirming(false)}
          >
            Cancel
          </Button>
          <Button variant="destructive" size="sm" onClick={onDelete}>
            Delete
          </Button>
        </>
      ) : (
        <>
          {canEdit && (
            <Button
              variant="ghost"
              size="icon-sm"
              title="Edit message"
              aria-label="Edit message"
              onClick={onEdit}
              className="[@media(pointer:coarse)]:size-11"
            >
              <Pencil />
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon-sm"
            title="Delete message"
            aria-label="Delete message"
            onClick={() => setConfirming(true)}
            className="hover:text-error [@media(pointer:coarse)]:size-11"
          >
            <Trash2 />
          </Button>
        </>
      )}
    </div>
  );
}
