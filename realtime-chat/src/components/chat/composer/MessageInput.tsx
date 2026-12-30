"use client";

import { CornerUpLeft, ImageIcon, Paperclip, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { EmojiPickerButton } from "@/components/chat/shared/EmojiPickerButton";
import { FileAttachmentPreview } from "@/components/chat/attachments/FileAttachmentPreview";
import { ImageAttachmentPreview } from "@/components/chat/attachments/ImageAttachmentPreview";
import { MentionList } from "./MentionList";
import { TypingIndicator } from "./TypingIndicator";
import { Button } from "@/components/ui/button";
import { useChatActions } from "@/hooks/useChatActions";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { unblockUser } from "@/hooks/useModerationActions";
import {
  insertMention,
  updateMentionQuery,
  useMentionSuggestions,
} from "@/hooks/useMentions";
import { useFileDrop } from "@/hooks/useFileDrop";
import { useTypingNotifier } from "@/hooks/useTypingNotifier";
import { getSnippetText } from "@/lib/chat-mappers";
import { getErrorMessage } from "@/lib/errors";
import {
  getPastedFiles,
  IMAGE_ACCEPT,
  resolveFileUrl,
  UPLOAD_ACCEPT,
  validateUpload,
} from "@/lib/files";
import { uploadFile } from "@/services/chat.service";
import { useChatStore } from "@/stores/chat.store";
import { getDraftKey, useDraftStore } from "@/stores/draft.store";
import { selectIsBlocked, useModerationStore } from "@/stores/moderation.store";
import { useUiStore } from "@/stores/ui.store";

interface Attachment {
  kind: "image" | "file";
  url: string;
  name: string;
  size: number;
}

interface PendingUpload {
  name: string;
  size: number;
  progress: number;
}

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

function DeletedUserNotice() {
  return (
    <div className="shrink-0 px-5 pt-1 pb-3">
      <p className="rounded-card border border-rule-2 bg-cotton px-4 py-3 text-sm text-ink">
        This person deleted their account, so you can’t message them anymore.
      </p>
    </div>
  );
}

// Không có threadId là ô soạn của khung chat chính.
export function MessageInput({ threadId }: { threadId?: string }) {
  const { me, other, conversation, findMember } = useChatParticipants();
  const { sendMessage, setTyping } = useChatActions();
  const recipientName = other
    ? other.name
    : conversation
      ? `#${conversation.name}`
      : "";
  const label = threadId ? "Reply in thread" : `Message ${recipientName}`;

  const conversationId = useChatStore((state) => state.activeConversationId);
  const draftKey = getDraftKey(conversationId, threadId);
  const text = useDraftStore((state) => state.drafts[draftKey] ?? "");
  const setDraft = useDraftStore((state) => state.setDraft);
  const setText = (value: string) => setDraft(draftKey, value);

  const isBlocked = useModerationStore(selectIsBlocked(other?.id));

  const isEditing = useChatStore((state) =>
    (threadId ? state.threadMessages : state.messages).some(
      (message) =>
        message.id === state.editingMessageId && message.threadId === threadId,
    ),
  );
  const setEditingMessageId = useChatStore(
    (state) => state.setEditingMessageId,
  );

  const replyingTo = useChatStore((state) =>
    threadId ? null : state.replyingTo,
  );
  const setReplyingTo = useChatStore((state) => state.setReplyingTo);
  const replyingToId = replyingTo?.id;

  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null);
  const [error, setError] = useState("");
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);

  const mentionSuggestions = useMentionSuggestions(draftKey);
  const mentionIndex = useUiStore((state) => state.mention?.index ?? 0);
  const setMention = useUiStore((state) => state.setMention);
  const setMentionIndex = useUiStore((state) => state.setMentionIndex);
  const mentionOpen = mentionSuggestions.length > 0;

  useEffect(() => () => setMention(null), [setMention]);

  const { handleInputChange, stopTyping } = useTypingNotifier(
    threadId ? undefined : setTyping,
  );

  useEffect(() => {
    const abortRef = uploadAbortRef;
    return () => abortRef.current?.abort();
  }, []);

  // Chỉ đưa focus về ô soạn khi nó đã rơi về <body>, để không giật focus nếu người dùng bấm sang chỗ khác.
  const wasEditingRef = useRef(isEditing);
  useEffect(() => {
    if (wasEditingRef.current && !isEditing && document.activeElement === document.body) {
      textareaRef.current?.focus();
    }
    wasEditingRef.current = isEditing;
  }, [isEditing]);

  useEffect(() => {
    if (replyingToId) textareaRef.current?.focus();
  }, [replyingToId]);

  useEffect(() => {
    if (threadId) textareaRef.current?.focus();
  }, [threadId]);

  const canSend = Boolean((text.trim() || attachment) && !pendingUpload);

  const handleSend = async () => {
    if (!canSend) return;

    const content = text.trim();
    const sending = attachment;
    const replyTo = replyingTo;
    const replyToId = replyTo?.id;

    setText("");
    setMention(null);
    setAttachment(null);
    if (!threadId) setReplyingTo(null);
    setError("");
    stopTyping();

    try {
      if (sending?.kind === "image") {
        await sendMessage(content, "image", {
          replyToId,
          threadId,
          imageUrl: sending.url,
        });
      } else if (sending) {
        await sendMessage(content, "file", {
          replyToId,
          threadId,
          fileUrl: sending.url,
          fileName: sending.name,
          fileSize: sending.size,
        });
      } else {
        await sendMessage(content, "text", { replyToId, threadId });
      }
    } catch (caught) {
      // Chỉ trả chữ lại nếu người dùng chưa gõ gì mới, không thì đè lên chữ của họ.
      if (!useDraftStore.getState().drafts[draftKey]) {
        setDraft(draftKey, content);
      }
      setAttachment((current) => current ?? sending);
      if (replyTo && !useChatStore.getState().replyingTo) {
        setReplyingTo(replyTo);
      }
      setError(
        caught instanceof Error ? caught.message : "Couldn’t send your message.",
      );
    }
  };

  const editLastOwnMessage = () => {
    const { messages, threadMessages } = useChatStore.getState();
    const lastOwn = (threadId ? threadMessages : messages).findLast(
      (message) =>
        message.threadId === threadId &&
        message.senderId === me?.id &&
        !message.imageUrl &&
        Boolean(message.content),
    );
    if (!lastOwn) return false;

    setEditingMessageId(lastOwn.id);
    return true;
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    // Bộ gõ Việt/Nhật/Trung đang soạn dở thì Enter là chốt chữ, không phải gửi.
    if (event.nativeEvent.isComposing) return;

    if (mentionOpen) {
      const count = mentionSuggestions.length;

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setMentionIndex((mentionIndex + step + count) % count);
        return;
      }

      if ((event.key === "Enter" && !event.shiftKey) || event.key === "Tab") {
        const member = mentionSuggestions[mentionIndex];
        if (member) {
          event.preventDefault();
          insertMention(member.name);
          return;
        }
      }

      if (event.key === "Escape") {
        event.preventDefault();
        setMention(null);
        return;
      }
    }

    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
      return;
    }

    if (event.key === "Escape" && replyingTo) {
      event.preventDefault();
      setReplyingTo(null);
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

  const attachFiles = async (files: File[]) => {
    if (files.length > 1) {
      setError("You can attach one file at a time.");
      return;
    }

    const [file] = files;
    if (!file) return;

    const problem = validateUpload(file);
    if (problem) {
      setError(problem);
      return;
    }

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

  const handlePickFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    // Xoá value để chọn lại đúng file vừa rồi vẫn kích hoạt onChange.
    event.target.value = "";
    void attachFiles(files);
  };

  const handlePaste = (event: React.ClipboardEvent) => {
    const files = getPastedFiles(event.clipboardData);
    if (files.length === 0) return;

    event.preventDefault();
    void attachFiles(files);
  };

  const isDraggingFile = useFileDrop(Boolean(threadId), (files) => {
    if (isBlocked || other?.deleted) return;

    textareaRef.current?.focus();
    void attachFiles(files);
  });

  if (other?.deleted) return <DeletedUserNotice />;
  if (isBlocked) return <BlockedNotice />;

  return (
    <div className="shrink-0 px-5 pt-1 pb-3">
      <div className="relative rounded-card border border-rule-2 bg-cotton transition-colors duration-[var(--dur-micro)] focus-within:border-muted has-[textarea:focus-visible]:outline-2 has-[textarea:focus-visible]:outline-focus">
        <MentionList draftKey={draftKey} />

        {isDraggingFile && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-card border-2 border-dashed border-accent bg-cotton text-sm font-semibold text-ink">
            <Paperclip aria-hidden="true" className="size-4" />
            Drop a file to attach it
          </div>
        )}

        {replyingTo && (
          <div className="flex items-center gap-2 border-b border-rule py-1.5 pr-1.5 pl-3 text-sm">
            <CornerUpLeft aria-hidden="true" className="size-4 shrink-0 text-muted" />
            <p className="min-w-0 flex-1 truncate text-muted">
              Replying to{" "}
              <span className="font-semibold text-ink">
                {findMember(replyingTo.senderId).name}
              </span>
              : {getSnippetText(replyingTo)}
            </p>
            <Button
              variant="ghost"
              size="icon-sm"
              title="Cancel reply"
              aria-label="Cancel reply"
              onClick={() => setReplyingTo(null)}
              className="[@media(pointer:coarse)]:size-11"
            >
              <X />
            </Button>
          </div>
        )}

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
          aria-label={label}
          aria-keyshortcuts="ArrowUp"
          aria-controls={mentionOpen ? "mention-list" : undefined}
          aria-activedescendant={
            mentionOpen ? `mention-option-${mentionIndex}` : undefined
          }
          placeholder={
            attachment || pendingUpload
              ? "Add a caption (optional)"
              : label
          }
          onChange={(event) => {
            setText(event.target.value);
            handleInputChange(event.target.value);
            updateMentionQuery(draftKey, event.target);
          }}
          onSelect={(event) => {
            // Chỉ đóng khi con trỏ rời khỏi đoạn "@..."; mở lại ở đây thì Esc sẽ vô hiệu.
            const { mention } = useUiStore.getState();
            const end = mention && mention.start + 1 + mention.query.length;
            if (mention && event.currentTarget.selectionStart !== end) {
              updateMentionQuery(draftKey, event.currentTarget);
            }
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={() => {
            stopTyping();
            setMention(null);
          }}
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
            {!threadId && (
              <p className="hidden text-xs text-muted sm:block">
                Enter to send, Shift+Enter for a new line, ↑ to edit
              </p>
            )}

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

      {!threadId && <TypingIndicator />}
    </div>
  );
}
