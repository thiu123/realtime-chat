import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  onBoard?: boolean;
  className?: string;
}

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
