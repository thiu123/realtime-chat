"use client";

import { X } from "lucide-react";
import NextImage from "next/image";

interface ImageAttachmentPreviewProps {
  /** Ảnh dạng base64 đang chờ gửi. */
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
        <NextImage
          src={src}
          alt="Image waiting to be sent"
          width={160}
          height={112}
          unoptimized // ảnh base64, Next không tối ưu được
          className="h-28 w-auto max-w-56 rounded-input border border-rule object-cover"
        />

        <button
          type="button"
          onClick={onRemove}
          title="Remove image"
          aria-label="Remove image"
          className="absolute -top-2 -right-2 flex size-6 cursor-pointer items-center justify-center rounded-full bg-board text-board-type transition-colors duration-[var(--dur-micro)] hover:bg-ink-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(pointer:coarse)]:size-11"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
