import { Info, Phone, Video } from "lucide-react";

import { ChatAvatar } from "./ChatAvatar";
import { Button } from "@/components/ui/button";
import { formatStatus } from "@/lib/utils";
import type { User } from "@/types/chat";

interface ChatHeaderProps {
  /** Người đang chat cùng. */
  user: User;
  detailsOpen: boolean;
  onToggleDetails: () => void;
}

/** Hai nút gọi mới chỉ là giao diện, chưa có chức năng. */
const PLACEHOLDER_ACTIONS = [
  { icon: Phone, label: "Voice call" },
  { icon: Video, label: "Video call" },
];

/** Thanh trên cùng của khung chat: tên + trạng thái của người kia, nút mở panel thông tin. */
export function ChatHeader({
  user,
  detailsOpen,
  onToggleDetails,
}: ChatHeaderProps) {
  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-rule px-5">
      <div className="flex min-w-0 items-center gap-3">
        <ChatAvatar
          src={user.avatar}
          alt={user.name}
          size="md"
          online={user.online}
          surface="paper"
        />

        <div className="min-w-0">
          <h1 className="truncate text-lg leading-tight">{user.name}</h1>
          <p className="truncate text-xs text-muted">
            {formatStatus(user) || (user.online ? "Online" : "Offline")}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-0.5">
        {PLACEHOLDER_ACTIONS.map(({ icon: Icon, label }) => (
          <Button
            key={label}
            variant="ghost"
            size="icon"
            title={`${label} (coming soon)`}
            aria-label={`${label} (coming soon)`}
            disabled
            className="[@media(pointer:coarse)]:size-11"
          >
            <Icon />
          </Button>
        ))}

        <Button
          variant={detailsOpen ? "secondary" : "ghost"}
          size="icon"
          onClick={onToggleDetails}
          aria-pressed={detailsOpen}
          title="Conversation details"
          aria-label="Conversation details"
          className="[@media(pointer:coarse)]:size-11"
        >
          <Info />
        </Button>
      </div>
    </div>
  );
}
