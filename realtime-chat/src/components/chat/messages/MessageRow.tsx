"use client";

import { format } from "date-fns";
import { Bookmark, Check, CheckCheck, Pin } from "lucide-react";

import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
import { FileAttachmentCard } from "@/components/chat/attachments/FileAttachmentCard";
import { MessageActions } from "./MessageActions";
import { MessageEditor } from "./MessageEditor";
import { ReactionBar } from "./ReactionBar";
import { ReplyQuote } from "./ReplyQuote";
import { ThreadButton } from "./ThreadButton";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { formatMessage } from "@/lib/format-message";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import { selectIsSaved, useSavedStore } from "@/stores/saved.store";
import { useUiStore } from "@/stores/ui.store";
import type { MessageListItem } from "@/types/chat";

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

export function MessageRow({ item }: { item: MessageListItem }) {
  const { message, compact, status, isThreadRoot } = item;

  const { me, findMember, isChannel } = useChatParticipants();
  // So sánh trong selector để dòng này chỉ vẽ lại khi chính nó bắt đầu / thôi sửa.
  const isEditing = useChatStore(
    (state) => !isThreadRoot && state.editingMessageId === message.id,
  );
  const isHighlighted = useChatStore(
    (state) => state.highlightedMessageId === message.id,
  );
  const isSaved = useSavedStore(selectIsSaved(message.id));
  const openLightbox = useUiStore((state) => state.openLightbox);

  if (!me) return null;
  const sender = findMember(message.senderId);

  const emojiOnly = message.content ? isOnlyEmoji(message.content) : false;
  const time = formatSentTime(message.timestamp);
  const mentionsMe = message.mentionedUserIds.includes(me.id);

  return (
    // `id` để useJumpToMessage tìm đúng dòng khi cần cuộn tới.
    <div
      id={isThreadRoot ? undefined : `message-${message.id}`}
      className={cn(
        "group relative flex gap-3 px-5 py-0.5 hover:bg-row-hover focus-within:bg-row-hover",
        !compact && "mt-3 pt-1",
        mentionsMe && "bg-accent/10 hover:bg-accent/10",
        isEditing && "bg-row-hover",
        isHighlighted && "bg-accent/20 hover:bg-accent/20",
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
          <MessageEditor message={message} />
        ) : (
          <>
            {(message.pinnedAt || isSaved) && (
              <p className="flex items-center gap-3 text-xs text-accent-2">
                {message.pinnedAt && (
                  <span className="flex items-center gap-1">
                    <Pin aria-hidden="true" className="size-3" />
                    Pinned
                  </span>
                )}
                {isSaved && (
                  <span className="flex items-center gap-1">
                    <Bookmark aria-hidden="true" className="size-3" />
                    Saved
                  </span>
                )}
              </p>
            )}

            {message.replyToId && <ReplyQuote message={message} />}

            {message.content && (
              <div
                className={cn(
                  "max-w-none whitespace-pre-wrap break-words text-print",
                  emojiOnly ? "text-3xl leading-tight" : "text-md leading-normal",
                )}
              >
                {formatMessage(
                  message.content,
                  message.mentionedUserIds.map((id) => findMember(id).name),
                )}
                {message.editedAt && (
                  <span
                    title={`Edited ${formatFullDate(message.editedAt)}`}
                    className="ml-1 text-xs text-muted"
                  >
                    (edited)
                  </span>
                )}
              </div>
            )}

            {message.imageUrl && (
              <button
                type="button"
                onClick={() =>
                  openLightbox(
                    message.imageUrl ?? "",
                    `Sent by ${sender.name} at ${time}`,
                  )
                }
                aria-label="Open image"
                className="mt-1 block cursor-zoom-in overflow-hidden rounded-card border border-rule focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- ảnh có thể là base64 (tin cũ) hoặc ở server khác, next/image không tối ưu được */}
                <img
                  src={message.imageUrl}
                  alt="Image sent in this conversation"
                  className="max-h-72 max-w-full object-cover sm:max-w-sm"
                />
              </button>
            )}

            <FileAttachmentCard message={message} />

            {message.reactions.length > 0 && <ReactionBar message={message} />}

            {!isThreadRoot && message.thread && (
              <ThreadButton message={message} />
            )}

            {status && !isChannel && (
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

      {!isEditing && !isThreadRoot && <MessageActions message={message} />}
    </div>
  );
}
