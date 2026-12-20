"use client";

import { X } from "lucide-react";

import { FileTypeIcon } from "./FileTypeIcon";
import { formatFileSize } from "@/lib/files";

interface FileAttachmentPreviewProps {
  name: string;
  /** Dung lượng, byte. */
  size: number;
  /** 0-100 khi đang tải lên; bỏ trống nghĩa là đã tải xong. */
  progress?: number;
  onRemove: () => void;
}

/**
 * Thẻ file nằm trong khung soạn tin: tên, dung lượng, và thanh tiến trình lúc đang tải lên.
 * Bấm nút X khi đang tải thì huỷ việc tải.
 */
export function FileAttachmentPreview({
  name,
  size,
  progress,
  onRemove,
}: FileAttachmentPreviewProps) {
  const uploading = progress !== undefined;

  return (
    <div className="px-3 pt-3">
      <div className="relative flex max-w-80 items-center gap-3 rounded-input border border-rule bg-paper px-3 py-2">
        <FileTypeIcon fileName={name} className="size-6 shrink-0 text-muted" />

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">{name}</p>

          {uploading ? (
            <div
              role="progressbar"
              aria-label={`Uploading ${name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              className="mt-1.5 h-1 overflow-hidden rounded-full bg-paper-3"
            >
              {/* Chỉ animate transform (scaleX) theo quy ước, không animate width. */}
              <div
                className="h-full origin-left bg-accent-2 transition-transform duration-[var(--dur-micro)]"
                style={{ transform: `scaleX(${progress / 100})` }}
              />
            </div>
          ) : (
            <p className="fig text-xs text-muted">{formatFileSize(size)}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onRemove}
          title={uploading ? "Cancel upload" : "Remove file"}
          aria-label={uploading ? "Cancel upload" : "Remove file"}
          className="absolute -top-2 -right-2 flex size-6 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors duration-[var(--dur-micro)] hover:bg-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(pointer:coarse)]:size-11"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
