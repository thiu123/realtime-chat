"use client";

import { Download } from "lucide-react";

import { FileTypeIcon } from "./FileTypeIcon";
import { formatFileSize } from "@/lib/files";
import type { Message } from "@/types/chat";

export function FileAttachmentCard({ message }: { message: Message }) {
  if (!message.fileUrl) return null;

  const name = message.fileName ?? "File";
  // `download` bị bỏ qua khi khác origin nên tên gốc đi theo `?name=` để server đặt đúng tên file.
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
