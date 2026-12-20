"use client";

import { X } from "lucide-react";

interface ImageAttachmentPreviewProps {
  /** Địa chỉ ảnh đã tải lên server, đang chờ gửi. */
  src: string;
  onRemove: () => void;
}

/** Ảnh xem trước nằm trong khung soạn tin, kèm nút bỏ chọn. */
export function ImageAttachmentPreview({
  src,
  onRemove,
}: ImageAttachmentPreviewProps) {
  return (
    <div className="px-3 pt-3">
      <div className="relative inline-block">
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh nằm ở server khác (cổng API), chưa khai báo remotePatterns cho next/image */}
        <img
          src={src}
          alt="Image waiting to be sent"
          className="h-28 w-auto max-w-56 rounded-input border border-rule object-cover"
        />

        <button
          type="button"
          onClick={onRemove}
          title="Remove image"
          aria-label="Remove image"
          className="absolute -top-2 -right-2 flex size-6 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors duration-[var(--dur-micro)] hover:bg-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(pointer:coarse)]:size-11"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
