"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { editMessage } from "@/hooks/useChatActions";
import { useChatStore } from "@/stores/chat.store";
import type { Message } from "@/types/chat";

/**
 * Ô sửa tin nhắn tại chỗ.
 * Enter = lưu, Shift+Enter = xuống dòng, Esc = huỷ.
 */
export function MessageEditor({ message }: { message: Message }) {
  const initialContent = message.content ?? "";
  const [content, setContent] = useState(initialContent);
  const setEditingMessageId = useChatStore(
    (state) => state.setEditingMessageId,
  );
  const onCancel = () => setEditingMessageId(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Tự focus và đưa con trỏ về cuối khi vừa mở ô sửa.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  }, []);

  const trimmed = content.trim();
  const canSave = trimmed.length > 0 && trimmed !== initialContent;

  // Lưu thì chỉ gửi lên server rồi đóng ô sửa; nội dung mới hiện ra khi nhận `messageUpdated`.
  const handleSave = () => {
    if (canSave) editMessage(message.id, trimmed);
    onCancel();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Đang gõ dở bằng bộ gõ tiếng Việt/Nhật/Trung thì Enter là để chốt chữ, không phải lưu.
    if (event.nativeEvent.isComposing) return;

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSave();
    }

    if (event.key === "Escape") onCancel();
  };

  return (
    <div className="mt-1 rounded-card border border-rule-2 bg-cotton p-2 focus-within:border-muted has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-focus">
      <textarea
        ref={textareaRef}
        value={content}
        name="edit-message"
        aria-label="Edit message"
        onChange={(event) => setContent(event.target.value)}
        onKeyDown={handleKeyDown}
        rows={2}
        className="autosize block max-h-60 min-h-12 w-full resize-none bg-transparent px-1 py-1 text-md text-print outline-none"
      />

      <div className="mt-1 flex items-center justify-between gap-2">
        <p className="text-xs text-muted">Enter to save, Esc to cancel</p>

        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleSave} disabled={!canSave}>
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}
