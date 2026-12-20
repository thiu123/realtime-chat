"use client";

import {
  Bookmark,
  BookmarkMinus,
  Check,
  Copy,
  Flag,
  Mail,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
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
import { QUICK_REACTIONS } from "@/lib/emojis";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import { selectIsSaved, useSavedStore } from "@/stores/saved.store";
import { useUiStore } from "@/stores/ui.store";
import type { Message } from "@/types/chat";

/**
 * Thanh công cụ nổi ở góc trên bên phải một tin nhắn (rê chuột hoặc Tab vào để thấy):
 * thả emoji nhanh + mở bảng chọn, copy nội dung, menu "More" (ghim, lưu, đánh dấu chưa đọc, báo cáo),
 * và với tin của mình thì thêm sửa / xoá. Xoá phải bấm xác nhận ngay tại chỗ vì không hoàn tác được.
 */
export function MessageActions({ message }: { message: Message }) {
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);

  // Sau 1,5 giây thì icon "đã copy" trở lại như cũ. Dọn hẹn giờ nếu tin bị gỡ khỏi màn hình trước đó.
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    if (!message.content) return;

    try {
      // Copy chữ gốc (còn nguyên *đậm*, `code`...), giống Slack.
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
    } catch (error) {
      // Trình duyệt chặn clipboard (trang không phải https/localhost, hoặc người dùng từ chối quyền).
      console.error("Không copy được tin nhắn:", error);
    }
  };
  const { me, other } = useChatParticipants();
  const setEditingMessageId = useChatStore(
    (state) => state.setEditingMessageId,
  );
  const conversationId = useChatStore((state) => state.activeConversationId);
  const isSaved = useSavedStore(selectIsSaved(message.id));
  const showNotice = useUiStore((state) => state.showNotice);
  const openReport = useUiStore((state) => state.openReport);

  // Tin của chính mình mới có nút sửa / xoá; thả emoji thì tin của ai cũng được.
  const isMine = message.senderId === me?.id;
  // Tin nhắn ảnh thì không sửa được nội dung chữ.
  const canEdit = isMine && !message.imageUrl && Boolean(message.content);
  const isPinned = Boolean(message.pinnedAt);
  const senderName = (isMine ? me : other)?.name ?? "Someone";

  /** Chạy một thao tác và báo lỗi (nếu có) bằng thông báo nhẹ ở đầu khung chat. */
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
        // Màn hình cảm ứng không có rê chuột: tin của mình luôn hiện thanh công cụ (như trước đây);
        // tin của người khác chỉ hiện sau khi chạm vào, kẻo mọi tin đều có một thanh nổi chồng lên nhau.
        isMine &&
          "[@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100",
        // Bảng chọn emoji đang mở thì giữ thanh công cụ hiện: lúc đó focus nằm trong bảng
        // (vẽ ra ngoài tin nhắn) nên tin nhắn không còn :focus-within.
        "has-[[data-state=open]]:pointer-events-auto has-[[data-state=open]]:opacity-100",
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

          {/* Báo cho trình đọc màn hình biết đã copy xong (nhãn của nút thì giữ nguyên). */}
          <span role="status" className="sr-only">
            {copied ? "Message copied" : ""}
          </span>

          {/* modal={false}: mở hộp thoại báo cáo từ một mục menu mà để modal thì trang bị khoá chuột. */}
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

              {/* Chỉ tin của người kia: tin của mình thì "chưa đọc" không có nghĩa. */}
              {!isMine && (
                <>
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

          {isMine && (
            <>
              <span aria-hidden="true" className="mx-0.5 h-5 w-px bg-rule" />

              {canEdit && (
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
