import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  /** Hành động duy nhất giúp lấp đầy khoảng trống này. */
  action?: ReactNode;
  /** Dùng trên nền tối (sidebar). */
  onBoard?: boolean;
  className?: string;
}

/**
 * Khối "chưa có gì ở đây": nói rõ thứ gì sẽ xuất hiện và việc cần làm để có nó.
 * Dùng khi chưa chọn cuộc trò chuyện, chưa có tin nhắn, hoặc tìm không ra kết quả.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  onBoard,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-3 px-6 py-12 text-center",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn("size-8", onBoard ? "text-board-muted" : "text-muted")}
        strokeWidth={1.5}
      />

      <div className="space-y-1">
        <h2
          className={cn(
            "text-lg",
            onBoard ? "text-board-type" : "text-ink",
          )}
        >
          {title}
        </h2>
        <p
          className={cn(
            "mx-auto max-w-[34ch] text-sm",
            onBoard ? "text-board-muted" : "text-muted",
          )}
        >
          {description}
        </p>
      </div>

      {action}
    </div>
  );
}
