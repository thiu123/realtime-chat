"use client";

import { Plus, Send } from "lucide-react";
import { useRef, useState } from "react";

import { EmojiPickerButton } from "./EmojiPickerButton";
import { ImageAttachmentPreview } from "./ImageAttachmentPreview";
import { TypingIndicator } from "./TypingIndicator";
import { Button } from "@/components/ui/button";
import { useTypingNotifier } from "@/hooks/useTypingNotifier";
import { readFileAsBase64 } from "@/lib/files";
import type { MessageType } from "@/types/api";

/** Ảnh gửi kèm được lưu base64 trong database nên phải giới hạn dung lượng. */
const MAX_IMAGE_SIZE = 2 * 1024 * 1024; // 2MB

interface MessageInputProps {
  /** Tên người đang chat cùng, dùng cho gợi ý "Message …". */
  recipientName: string;
  typingUser?: string;
  onSend: (content: string, type?: MessageType, imageUrl?: string) => void;
  onTypingChange: (isTyping: boolean) => void;
}

/** Khung soạn tin kiểu Slack: một hộp có viền, ô nhập nhiều dòng và hàng nút ở dưới. */
export function MessageInput({
  recipientName,
  typingUser,
  onSend,
  onTypingChange,
}: MessageInputProps) {
  const [text, setText] = useState("");
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageError, setImageError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { handleInputChange, stopTyping } = useTypingNotifier(onTypingChange);

  const canSend = Boolean(text.trim() || imageBase64);

  const handleSend = () => {
    if (!canSend) return;

    if (imageBase64) {
      // Ảnh có thể kèm chú thích, nên vẫn gửi cả phần chữ.
      onSend(text.trim(), "image", imageBase64);
      setImageBase64(null);
    } else {
      onSend(text.trim(), "text");
    }

    setText("");
    stopTyping();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // Đang gõ dở bằng bộ gõ tiếng Việt/Nhật/Trung thì Enter là để chốt chữ, không phải gửi.
    if (event.nativeEvent.isComposing) return;

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  const handlePickImage = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    // Xoá value ngay để chọn lại đúng file vừa rồi vẫn kích hoạt onChange.
    event.target.value = "";

    if (!file) return;

    if (file.size > MAX_IMAGE_SIZE) {
      setImageError("That image is over 2 MB. Pick a smaller one.");
      return;
    }

    try {
      setImageBase64(await readFileAsBase64(file));
      setImageError("");
    } catch {
      setImageError("Couldn’t read that image. Try another one.");
    }
  };

  return (
    <div className="shrink-0 px-5 pt-1 pb-3">
      <div className="rounded-card border border-rule-2 bg-cotton transition-colors duration-[var(--dur-micro)] focus-within:border-muted has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-focus">
        {imageBase64 && (
          <ImageAttachmentPreview
            src={imageBase64}
            onRemove={() => setImageBase64(null)}
          />
        )}

        <textarea
          value={text}
          name="message"
          rows={2}
          aria-label={`Message ${recipientName}`}
          placeholder={
            imageBase64 ? "Add a caption (optional)" : `Message ${recipientName}`
          }
          onChange={(event) => {
            setText(event.target.value);
            handleInputChange(event.target.value);
          }}
          onKeyDown={handleKeyDown}
          onBlur={stopTyping}
          className="autosize block max-h-52 min-h-14 w-full resize-none bg-transparent px-3 pt-3 pb-1 text-md text-print outline-none placeholder:text-muted"
        />

        <div className="flex items-center justify-between gap-2 px-2 pb-2">
          <div className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon-sm"
              title="Attach an image"
              aria-label="Attach an image"
              onClick={() => fileInputRef.current?.click()}
              className="[@media(pointer:coarse)]:size-11"
            >
              <Plus />
            </Button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              aria-label="Choose an image to attach"
              onChange={handlePickImage}
              className="hidden"
            />

            <EmojiPickerButton
              onEmojiSelect={(emoji) => setText((prev) => prev + emoji)}
            />
          </div>

          <div className="flex items-center gap-3">
            <p className="hidden text-xs text-muted sm:block">
              Enter to send, Shift+Enter for a new line
            </p>

            <Button
              onClick={handleSend}
              disabled={!canSend}
              title="Send message"
              aria-label="Send message"
              size="icon-sm"
              className="w-10 [@media(pointer:coarse)]:size-11"
            >
              <Send />
            </Button>
          </div>
        </div>
      </div>

      {imageError && (
        <p role="alert" className="px-1 pt-1.5 text-xs text-error">
          {imageError}
        </p>
      )}

      <TypingIndicator userName={typingUser} />
    </div>
  );
}
