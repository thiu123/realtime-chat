"use client";

import { format } from "date-fns";
import { Check, CheckCheck } from "lucide-react";
import { useState } from "react";

import { ChatAvatar } from "./Avatar";
import { ImageLightbox } from "./ImageLightbox";
import { MessageActions } from "./MessageActions";
import { MessageEditor } from "./MessageEditor";
import { cn } from "@/lib/utils";
import type { Message } from "@/types/chat";

interface MessageRowProps {
  message: Message;
  sender: { name: string; avatar?: string };
  isMine: boolean;
  /** true khi tin này nối tiếp tin trước của cùng người gửi: bỏ avatar và tên, giờ hiện ở lề trái khi rê chuột. */
  compact: boolean;
  /** Chỉ truyền cho tin cuối cùng của mình: "sent" hoặc "seen". */
  status?: "sent" | "seen";
  onEdit: (messageId: string, content: string) => void;
  onDelete: (messageId: string) => void;
}

/** Tin nhắn chỉ toàn emoji thì hiển thị to hơn. */
function isOnlyEmoji(text: string): boolean {
  const withoutEmoji = text
    .replace(/(\p{Emoji_Presentation}|\p{Extended_Pictographic})/gu, "")
    .trim();

  return withoutEmoji.length === 0 && text.trim().length > 0;
}

function formatSentTime(timestamp: string): string {
  const date = new Date(timestamp);
  return isNaN(date.getTime()) ? "--:--" : format(date, "HH:mm");
}

function formatFullDate(timestamp: string): string {
  const date = new Date(timestamp);
  return isNaN(date.getTime()) ? "" : format(date, "PPPp");
}

/**
 * Một tin nhắn kiểu Slack: hàng phẳng căn trái, avatar + tên + giờ ở tin đầu của mỗi cụm,
 * các tin nối tiếp chỉ có nội dung.
 */
export function MessageRow({
  message,
  sender,
  isMine,
  compact,
  status,
  onEdit,
  onDelete,
}: MessageRowProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isImageOpen, setIsImageOpen] = useState(false);

  const hasImage = Boolean(message.imageUrl);
  const emojiOnly = message.content ? isOnlyEmoji(message.content) : false;
  const canEdit = isMine && !hasImage && Boolean(message.content);
  const time = formatSentTime(message.timestamp);

  return (
    <div
      className={cn(
        "group relative flex gap-3 px-5 py-0.5 hover:bg-row-hover focus-within:bg-row-hover",
        !compact && "mt-3 pt-1",
        isEditing && "bg-row-hover",
      )}
    >
      <div className="w-9 shrink-0">
        {compact ? (
          <time
            dateTime={message.timestamp}
            title={formatFullDate(message.timestamp)}
            className="fig invisible block text-right text-xs leading-6 text-muted group-hover:visible group-focus-within:visible"
          >
            {time}
          </time>
        ) : (
          <ChatAvatar src={sender.avatar} alt={sender.name} size="md" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        {!compact && (
          <div className="flex items-baseline gap-2">
            <span className="truncate font-semibold text-ink">
              {sender.name}
            </span>
            <time
              dateTime={message.timestamp}
              title={formatFullDate(message.timestamp)}
              className="fig shrink-0 text-xs text-muted"
            >
              {time}
            </time>
          </div>
        )}

        {isEditing ? (
          <MessageEditor
            initialContent={message.content ?? ""}
            onCancel={() => setIsEditing(false)}
            onSave={(content) => {
              onEdit(message.id, content);
              setIsEditing(false);
            }}
          />
        ) : (
          <>
            {message.content && (
              <p
                className={cn(
                  "max-w-none whitespace-pre-wrap break-words text-print",
                  emojiOnly ? "text-3xl leading-tight" : "text-md leading-normal",
                )}
              >
                {message.content}
              </p>
            )}

            {message.imageUrl && (
              <>
                <button
                  type="button"
                  onClick={() => setIsImageOpen(true)}
                  aria-label="Open image"
                  className="mt-1 block cursor-zoom-in overflow-hidden rounded-card border border-rule focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- ảnh là chuỗi base64 nên next/image không tối ưu được */}
                  <img
                    src={message.imageUrl}
                    alt="Image sent in this conversation"
                    className="max-h-72 max-w-full object-cover sm:max-w-sm"
                  />
                </button>

                <ImageLightbox
                  src={message.imageUrl}
                  description={`Sent by ${sender.name} at ${time}`}
                  open={isImageOpen}
                  onOpenChange={setIsImageOpen}
                />
              </>
            )}

            {status && (
              <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                {status === "seen" ? (
                  <CheckCheck aria-hidden="true" className="size-3.5 text-accent-2" />
                ) : (
                  <Check aria-hidden="true" className="size-3.5" />
                )}
                {status === "seen" ? "Seen" : "Sent"}
              </p>
            )}
          </>
        )}
      </div>

      {isMine && !isEditing && (
        <MessageActions
          canEdit={canEdit}
          onEdit={() => setIsEditing(true)}
          onDelete={() => onDelete(message.id)}
        />
      )}
    </div>
  );
}
