"use client";

import {
  Bookmark,
  BookmarkMinus,
  Check,
  Copy,
  Flag,
  Mail,
  MessageSquareText,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Reply,
  SmilePlus,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";

import { ReactionPicker } from "./ReactionPicker";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  deleteMessage,
  markMessageUnread,
  pinMessage,
  toggleReaction,
} from "@/hooks/useChatActions";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { saveMessage, unsaveMessage } from "@/hooks/useSavedActions";
import { openThread } from "@/hooks/useThread";
import { QUICK_REACTIONS } from "@/lib/emojis";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import { selectIsSaved, useSavedStore } from "@/stores/saved.store";
import { useUiStore } from "@/stores/ui.store";
import type { Message } from "@/types/chat";

export function MessageActions({ message }: { message: Message }) {
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    if (!message.content) return;

    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
    } catch (error) {
      console.error("Không copy được tin nhắn:", error);
    }
  };
  const { me, findMember, isChannelAdmin } = useChatParticipants();
  const setEditingMessageId = useChatStore(
    (state) => state.setEditingMessageId,
  );
  const setReplyingTo = useChatStore((state) => state.setReplyingTo);
  const conversationId = useChatStore((state) => state.activeConversationId);
  const isSaved = useSavedStore(selectIsSaved(message.id));
  const showNotice = useUiStore((state) => state.showNotice);
  const openReport = useUiStore((state) => state.openReport);

  const isMine = message.senderId === me?.id;
  const canDelete = isMine || isChannelAdmin;
  const canEdit = isMine && !message.imageUrl && Boolean(message.content);
  const isPinned = Boolean(message.pinnedAt);
  const senderName = findMember(message.senderId).name;

  const run = async (action: () => Promise<unknown>, fallback: string) => {
    try {
      await action();
    } catch (caught) {
      showNotice(getErrorMessage(caught, fallback));
    }
  };

  return (
    <div
      className={cn(
        "pointer-events-none absolute -top-4 right-5 flex items-center gap-0.5 rounded-card border border-rule bg-cotton p-0.5 opacity-0 shadow-card transition-opacity duration-[var(--dur-micro)]",
        "group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100",
        // Màn hình cảm ứng không rê chuột được: tin của mình luôn hiện thanh công cụ, tin người khác hiện sau khi chạm.
        isMine &&
          "[@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100",
        // Bảng emoji đang mở thì giữ thanh công cụ hiện, vì focus nằm ngoài tin nhắn.
        "has-[[data-state=open]]:pointer-events-auto has-[[data-state=open]]:opacity-100",
        confirming && "pointer-events-auto opacity-100",
      )}
    >
      {confirming ? (
        <>
          <span className="px-2 text-sm text-ink">
            {message.thread
              ? "Delete this message and its replies?"
              : "Delete this message?"}
          </span>
          <Button
            variant="outline"
            size="sm"
            autoFocus
            onClick={() => setConfirming(false)}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => deleteMessage(message.id)}
          >
            Delete
          </Button>
        </>
      ) : (
        <>
          {QUICK_REACTIONS.map((emoji) => (
            <Button
              key={emoji}
              variant="ghost"
              size="icon-sm"
              title={`React with ${emoji}`}
              aria-label={`React with ${emoji}`}
              onClick={() => toggleReaction(message.id, emoji)}
              className="text-base [@media(pointer:coarse)]:size-11"
            >
              {emoji}
            </Button>
          ))}

          <ReactionPicker messageId={message.id}>
            <Button
              variant="ghost"
              size="icon-sm"
              title="Add reaction"
              aria-label="Add reaction"
              className="[@media(pointer:coarse)]:size-11"
            >
              <SmilePlus />
            </Button>
          </ReactionPicker>

          {!message.threadId && (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                title="Reply"
                aria-label="Reply"
                onClick={() => setReplyingTo(message)}
                className="[@media(pointer:coarse)]:size-11"
              >
                <Reply />
              </Button>

              <Button
                variant="ghost"
                size="icon-sm"
                title="Reply in thread"
                aria-label="Reply in thread"
                onClick={() => openThread(message.id)}
                className="[@media(pointer:coarse)]:size-11"
              >
                <MessageSquareText />
              </Button>
            </>
          )}

          {message.content && (
            <Button
              variant="ghost"
              size="icon-sm"
              title={copied ? "Copied" : "Copy text"}
              aria-label="Copy text"
              onClick={handleCopy}
              className="[@media(pointer:coarse)]:size-11"
            >
              {copied ? <Check /> : <Copy />}
            </Button>
          )}

          <span role="status" className="sr-only">
            {copied ? "Message copied" : ""}
          </span>

          {/* modal={false}: nếu không, mở hộp thoại báo cáo từ mục menu sẽ khoá chuột cả trang. */}
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                title="More actions"
                aria-label="More actions"
                className="[@media(pointer:coarse)]:size-11"
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem
                className="cursor-pointer"
                onSelect={() =>
                  void run(
                    () => pinMessage(message.id, !isPinned),
                    "Couldn’t update the pin. Try again.",
                  )
                }
              >
                {isPinned ? <PinOff /> : <Pin />}
                {isPinned ? "Unpin message" : "Pin message"}
              </DropdownMenuItem>

              <DropdownMenuItem
                className="cursor-pointer"
                onSelect={() =>
                  void run(
                    () =>
                      isSaved
                        ? unsaveMessage(message.id)
                        : saveMessage(message, conversationId, senderName),
                    "Couldn’t update your saved items. Try again.",
                  )
                }
              >
                {isSaved ? <BookmarkMinus /> : <Bookmark />}
                {isSaved ? "Remove from saved" : "Save for later"}
              </DropdownMenuItem>

              {!isMine && (
                <>
                  {!message.threadId && (
                    <DropdownMenuItem
                      className="cursor-pointer"
                      onSelect={() =>
                        void run(
                          () => markMessageUnread(message.id),
                          "Couldn’t mark as unread. Try again.",
                        )
                      }
                    >
                      <Mail />
                      Mark unread
                    </DropdownMenuItem>
                  )}

                  <DropdownMenuSeparator />

                  <DropdownMenuItem
                    className="cursor-pointer"
                    onSelect={() =>
                      openReport({
                        userId: message.senderId,
                        userName: senderName,
                        messageId: message.id,
                      })
                    }
                  >
                    <Flag />
                    Report message
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          {canDelete && (
            <>
              <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-rule" />

              {isMine && canEdit && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Edit message"
                  aria-label="Edit message"
                  onClick={() => setEditingMessageId(message.id)}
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
        </>
      )}
    </div>
  );
}
