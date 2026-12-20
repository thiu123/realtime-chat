"use client";

import { ImageIcon, Paperclip, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { EmojiPickerButton } from "./EmojiPickerButton";
import { FileAttachmentPreview } from "./FileAttachmentPreview";
import { ImageAttachmentPreview } from "./ImageAttachmentPreview";
import { TypingIndicator } from "./TypingIndicator";
import { Button } from "@/components/ui/button";
import { useChatActions } from "@/hooks/useChatActions";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { unblockUser } from "@/hooks/useModerationActions";
import { useTypingNotifier } from "@/hooks/useTypingNotifier";
import { getErrorMessage } from "@/lib/errors";
import {
  IMAGE_ACCEPT,
  resolveFileUrl,
  UPLOAD_ACCEPT,
  validateUpload,
} from "@/lib/files";
import { uploadFile } from "@/services/chat.service";
import { selectActiveDraft, useChatStore } from "@/stores/chat.store";
import { selectIsBlocked, useModerationStore } from "@/stores/moderation.store";
import { useUiStore } from "@/stores/ui.store";

/** Ảnh hoặc file đã tải lên server xong, đang chờ gửi cùng tin nhắn. */
interface Attachment {
  kind: "image" | "file";
  /** Đường dẫn trên server ("/api/uploads/..."), đúng thứ cần gửi kèm tin. */
  url: string;
  name: string;
  size: number;
}

/** File đang tải lên. */
interface PendingUpload {
  name: string;
  size: number;
  /** 0-100. */
  progress: number;
}

/**
 * Thay cho ô soạn tin khi mình đã chặn người kia: chặn là hai chiều, server sẽ từ chối tin gửi đi,
 * nên nói thẳng ra thay vì để người dùng gõ rồi nhận lỗi.
 */
function BlockedNotice() {
  const { other } = useChatParticipants();
  const showNotice = useUiStore((state) => state.showNotice);
  const [busy, setBusy] = useState(false);

  if (!other) return null;

  const handleUnblock = async () => {
    setBusy(true);
    try {
      await unblockUser(other.id);
    } catch (caught) {
      showNotice(getErrorMessage(caught, "Couldn’t unblock this person. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="shrink-0 px-5 pt-1 pb-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-rule-2 bg-cotton px-4 py-3">
        <p className="text-sm text-ink">
          You blocked <span className="font-semibold">{other.name}</span>. Unblock
          them to send messages.
        </p>
        <Button variant="outline" size="sm" disabled={busy} onClick={handleUnblock}>
          Unblock
        </Button>
      </div>
    </div>
  );
}

/**
 * Khung soạn tin kiểu Slack: một hộp có viền, ô nhập nhiều dòng và hàng nút ở dưới.
 *
 * - Chữ đang gõ lưu thành bản nháp theo từng đoạn chat (`chat.store.drafts`).
 * - Ô trống mà bấm ↑ thì mở sửa tin gần nhất của mình, giống Slack.
 * - Ảnh và file được tải lên server NGAY khi chọn (có thanh tiến trình); gửi tin chỉ kèm đường dẫn.
 * - Server từ chối tin (đã chặn nhau...) thì chữ và file được trả lại ô soạn kèm câu báo lỗi.
 *
 * ChatPanel gắn `key` theo đoạn chat nên mỗi lần đổi đoạn chat, component này được tạo
 * lại từ đầu: file đính kèm và lỗi của đoạn chat trước không bị mang sang.
 */
export function MessageInput() {
  const { me, other } = useChatParticipants();
  const { sendMessage, setTyping } = useChatActions();
  // Tên người đang chat cùng, dùng cho gợi ý "Message …".
  const recipientName = other?.name ?? "";

  const conversationId = useChatStore((state) => state.activeConversationId);
  const text = useChatStore(selectActiveDraft);
  const setDraft = useChatStore((state) => state.setDraft);
  const setText = (value: string) => setDraft(conversationId, value);

  const isBlocked = useModerationStore(selectIsBlocked(other?.id));

  const isEditing = useChatStore((state) => state.editingMessageId !== null);
  const setEditingMessageId = useChatStore(
    (state) => state.setEditingMessageId,
  );

  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null);
  const [error, setError] = useState("");
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Dùng để huỷ lần tải lên đang chạy (bấm X trên thẻ file, hoặc rời đoạn chat).
  const uploadAbortRef = useRef<AbortController | null>(null);

  const { handleInputChange, stopTyping } = useTypingNotifier(setTyping);

  // Rời đoạn chat khi đang tải lên thì huỷ luôn, khỏi để file mồ côi trên server và khỏi tốn băng thông.
  useEffect(() => {
    const abortRef = uploadAbortRef;
    return () => abortRef.current?.abort();
  }, []);

  // Sửa xong (hoặc huỷ) một tin thì đưa con trỏ về ô soạn tin. Chỉ làm khi focus đã "rơi"
  // về <body> (ô sửa vừa biến mất), để không giật focus nếu người dùng đã bấm sang chỗ khác.
  const wasEditingRef = useRef(isEditing);
  useEffect(() => {
    if (wasEditingRef.current && !isEditing && document.activeElement === document.body) {
      textareaRef.current?.focus();
    }
    wasEditingRef.current = isEditing;
  }, [isEditing]);

  // Đang tải lên thì chưa cho gửi: tin sẽ thiếu file.
  const canSend = Boolean((text.trim() || attachment) && !pendingUpload);

  const handleSend = async () => {
    if (!canSend) return;

    const content = text.trim();
    const sending = attachment;

    // Xoá ô soạn ngay cho cảm giác nhanh; thất bại thì trả lại bên dưới.
    setText("");
    setAttachment(null);
    setError("");
    stopTyping();

    try {
      if (sending?.kind === "image") {
        // Ảnh có thể kèm chú thích, nên vẫn gửi cả phần chữ.
        await sendMessage(content, "image", { imageUrl: sending.url });
      } else if (sending) {
        await sendMessage(content, "file", {
          fileUrl: sending.url,
          fileName: sending.name,
          fileSize: sending.size,
        });
      } else {
        await sendMessage(content, "text");
      }
    } catch (caught) {
      // Không để mất tin trong im lặng. Chỉ trả chữ lại nếu người dùng chưa gõ gì mới (không thì
      // đè lên chữ mới của họ).
      if (!useChatStore.getState().drafts[conversationId]) {
        setDraft(conversationId, content);
      }
      setAttachment((current) => current ?? sending);
      setError(
        caught instanceof Error ? caught.message : "Couldn’t send your message.",
      );
    }
  };

  /** ↑ ở ô trống: mở ô sửa cho tin chữ gần nhất mình đã gửi trong đoạn chat này. */
  const editLastOwnMessage = () => {
    const lastOwn = useChatStore
      .getState()
      .messages.findLast(
        (message) =>
          message.senderId === me?.id &&
          !message.imageUrl &&
          Boolean(message.content),
      );
    if (!lastOwn) return false;

    setEditingMessageId(lastOwn.id);
    return true;
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // Đang gõ dở bằng bộ gõ tiếng Việt/Nhật/Trung thì Enter là để chốt chữ, không phải gửi.
    if (event.nativeEvent.isComposing) return;

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
      return;
    }

    const noModifier =
      !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey;
    if (event.key === "ArrowUp" && noModifier && !text && !attachment) {
      if (editLastOwnMessage()) event.preventDefault();
    }
  };

  const cancelUpload = () => {
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    setPendingUpload(null);
  };

  /** Chọn ảnh hoặc file: kiểm tra, tải lên server, rồi giữ đường dẫn để gửi kèm tin. */
  const handlePickFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Xoá value ngay để chọn lại đúng file vừa rồi vẫn kích hoạt onChange.
    event.target.value = "";

    if (!file) return;

    const problem = validateUpload(file);
    if (problem) {
      setError(problem);
      return;
    }

    // Chỉ đính kèm một thứ mỗi tin: chọn cái mới thì thay cái cũ.
    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;

    setError("");
    setAttachment(null);
    setPendingUpload({ name: file.name, size: file.size, progress: 0 });

    try {
      const result = await uploadFile(file, {
        signal: controller.signal,
        onProgress: (progress) =>
          setPendingUpload((current) =>
            current ? { ...current, progress } : current,
          ),
      });

      setAttachment({
        kind: result.isImage ? "image" : "file",
        url: result.url,
        name: result.name,
        size: result.size,
      });
    } catch (caught) {
      // Bị huỷ chủ động (bấm X, chọn file khác) thì không phải lỗi.
      if (!controller.signal.aborted) {
        setError(getErrorMessage(caught, "Couldn’t upload that file. Try again."));
      }
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
        setPendingUpload(null);
      }
    }
  };

  if (isBlocked) return <BlockedNotice />;

  return (
    <div className="shrink-0 px-5 pt-1 pb-3">
      <div className="rounded-card border border-rule-2 bg-cotton transition-colors duration-[var(--dur-micro)] focus-within:border-muted has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-focus">
        {pendingUpload ? (
          <FileAttachmentPreview
            name={pendingUpload.name}
            size={pendingUpload.size}
            progress={pendingUpload.progress}
            onRemove={cancelUpload}
          />
        ) : attachment?.kind === "image" ? (
          <ImageAttachmentPreview
            src={resolveFileUrl(attachment.url) ?? attachment.url}
            onRemove={() => setAttachment(null)}
          />
        ) : attachment ? (
          <FileAttachmentPreview
            name={attachment.name}
            size={attachment.size}
            onRemove={() => setAttachment(null)}
          />
        ) : null}

        <textarea
          ref={textareaRef}
          value={text}
          name="message"
          rows={2}
          aria-label={`Message ${recipientName}`}
          aria-keyshortcuts="ArrowUp"
          placeholder={
            attachment || pendingUpload
              ? "Add a caption (optional)"
              : `Message ${recipientName}`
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
              onClick={() => imageInputRef.current?.click()}
              className="[@media(pointer:coarse)]:size-11"
            >
              <ImageIcon />
            </Button>

            <Button
              variant="ghost"
              size="icon-sm"
              title="Attach a file"
              aria-label="Attach a file"
              onClick={() => fileInputRef.current?.click()}
              className="[@media(pointer:coarse)]:size-11"
            >
              <Paperclip />
            </Button>

            <input
              ref={imageInputRef}
              type="file"
              accept={IMAGE_ACCEPT}
              aria-label="Choose an image to attach"
              onChange={handlePickFile}
              className="hidden"
            />

            <input
              ref={fileInputRef}
              type="file"
              accept={UPLOAD_ACCEPT}
              aria-label="Choose a file to attach"
              onChange={handlePickFile}
              className="hidden"
            />

            <EmojiPickerButton onEmojiSelect={(emoji) => setText(text + emoji)} />
          </div>

          <div className="flex items-center gap-3">
            <p className="hidden text-xs text-muted sm:block">
              Enter to send, Shift+Enter for a new line, ↑ to edit
            </p>

            <Button
              onClick={() => void handleSend()}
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

      {error && (
        <p role="alert" className="px-1 pt-1.5 text-xs text-error">
          {error}
        </p>
      )}

      <TypingIndicator />
    </div>
  );
}
