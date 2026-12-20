"use client";

import { Smile } from "lucide-react";
import { useState } from "react";

import { EmojiPickerButton } from "./EmojiPickerButton";
import { FormError } from "@/components/ui/form-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { STATUS_PRESETS } from "@/lib/emojis";
import { formatStatus } from "@/lib/utils";
import { chatSocket } from "@/services/socket.service";
import { useAuthStore } from "@/stores/auth.store";
import { useUiStore } from "@/stores/ui.store";

/** Khớp với độ dài cột trong database (status_text). */
const MAX_STATUS_LENGTH = 100;

/**
 * Phần form nằm riêng một component: Radix chỉ gắn nội dung hộp thoại khi đang mở,
 * nên mỗi lần mở lại form tự nạp trạng thái hiện tại, không cần useEffect để reset.
 */
function StatusForm() {
  const user = useAuthStore((state) => state.user);
  const setStatusDialogOpen = useUiStore((state) => state.setStatusDialogOpen);
  const onDone = () => setStatusDialogOpen(false);
  const updateStatus = useAuthStore((state) => state.updateStatus);

  const [emoji, setEmoji] = useState(user?.statusEmoji ?? "");
  const [text, setText] = useState(user?.statusText ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const hasStatus = Boolean(formatStatus(user));

  /** Gửi lên server; thành công thì cập nhật store rồi đóng hộp thoại. */
  const save = async (nextEmoji: string, nextText: string) => {
    setIsSaving(true);
    setError("");

    try {
      await chatSocket.updateStatus({
        statusEmoji: nextEmoji,
        statusText: nextText,
      });
      updateStatus(nextEmoji, nextText);
      onDone();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Could not save the status",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void save(emoji, text.trim());
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="flex items-center gap-2">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-input border border-rule-2 bg-cotton text-xl text-muted"
        >
          {emoji || <Smile className="size-5" />}
        </span>

        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={MAX_STATUS_LENGTH}
          placeholder="What's your status?"
          aria-label="Status text"
          autoFocus
        />

        <EmojiPickerButton onEmojiSelect={setEmoji} />
      </div>

      <div>
        <p className="mb-1 text-sm text-muted">Suggestions</p>
        <ul>
          {STATUS_PRESETS.map((preset) => (
            <li key={preset.text}>
              <button
                type="button"
                onClick={() => {
                  setEmoji(preset.emoji);
                  setText(preset.text);
                }}
                className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-2 text-left text-sm transition-colors duration-[var(--dur-micro)] hover:bg-paper-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
              >
                <span aria-hidden="true" className="text-xl">
                  {preset.emoji}
                </span>
                {preset.text}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <FormError message={error} />

      <DialogFooter>
        {hasStatus && (
          <Button
            type="button"
            variant="ghost"
            disabled={isSaving}
            onClick={() => void save("", "")}
            className="sm:mr-auto"
          >
            Clear status
          </Button>
        )}

        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSaving}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * Hộp thoại đặt trạng thái cá nhân (emoji + dòng chữ), mở từ menu ảnh đại diện.
 * Mở/đóng qua `statusDialogOpen` ở ui.store.
 */
export function StatusDialog() {
  const open = useUiStore((state) => state.statusDialogOpen);
  const onOpenChange = useUiStore((state) => state.setStatusDialogOpen);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Set a status</DialogTitle>
          <DialogDescription>
            Let people know what you&apos;re up to.
          </DialogDescription>
        </DialogHeader>

        <StatusForm />
      </DialogContent>
    </Dialog>
  );
}
