"use client";

import { Download } from "lucide-react";

import { FileTypeIcon } from "./FileTypeIcon";
import { formatFileSize } from "@/lib/files";
import type { Message } from "@/types/chat";

/**
 * Thẻ file đính kèm trong một tin nhắn: icon theo loại file, tên, dung lượng, bấm để tải.
 * Server trả file không phải ảnh kèm header tải xuống nên bấm vào là tải về, không mở trong tab.
 */
export function FileAttachmentCard({ message }: { message: Message }) {
  if (!message.fileUrl) return null;

  const name = message.fileName ?? "File";
  // `download` của thẻ <a> bị trình duyệt bỏ qua khi file ở origin khác (API cổng 5000, web cổng 3000),
  // nên tên gốc phải đi theo `?name=` để server đặt đúng tên file lúc tải về (không thì ra tên uuid).
  const href = `${message.fileUrl}?name=${encodeURIComponent(name)}`;

  return (
    <a
      href={href}
      download={name}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Download ${name}`}
      className="mt-1 flex max-w-80 items-center gap-3 rounded-card border border-rule bg-cotton px-3 py-2 transition-colors duration-[var(--dur-micro)] hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <FileTypeIcon fileName={name} className="size-7 shrink-0 text-muted" />

      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-ink">{name}</span>
        {message.fileSize !== undefined && (
          <span className="fig block text-xs text-muted">
            {formatFileSize(message.fileSize)}
          </span>
        )}
      </span>

      <Download aria-hidden="true" className="size-4 shrink-0 text-muted" />
    </a>
  );
}
