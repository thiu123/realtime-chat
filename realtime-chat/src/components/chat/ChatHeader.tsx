"use client";

import { Bell, BellOff, Info, Phone, Pin, Video } from "lucide-react";

import { ChatAvatar } from "./ChatAvatar";
import { Button } from "@/components/ui/button";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { formatStatus } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import {
  selectIsMuted,
  useNotificationStore,
} from "@/stores/notification.store";
import { useUiStore } from "@/stores/ui.store";

/** Hai nút gọi mới chỉ là giao diện, chưa có chức năng. */
const PLACEHOLDER_ACTIONS = [
  { icon: Phone, label: "Voice call" },
  { icon: Video, label: "Video call" },
];

/** Thanh trên cùng của khung chat: tên + trạng thái của người kia, nút mở panel thông tin. */
export function ChatHeader() {
  const { other: user } = useChatParticipants();
  const detailsOpen = useUiStore((state) => state.detailsOpen);
  const toggleDetails = useUiStore((state) => state.toggleDetails);
  const conversationId = useChatStore((state) => state.activeConversationId);
  const muted = useNotificationStore(selectIsMuted(conversationId));
  const toggleMuted = useNotificationStore((state) => state.toggleMuted);
  const pinnedCount = useChatStore((state) => state.pinnedMessages.length);
  const setPinnedDialogOpen = useUiStore((state) => state.setPinnedDialogOpen);

  if (!user) return null;

  const muteLabel = muted ? "Unmute conversation" : "Mute conversation";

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

        {/* Tin đã ghim: số lượng nằm trên nút, bấm để mở danh sách. */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setPinnedDialogOpen(true)}
          title="Pinned messages"
          aria-label={`Pinned messages (${pinnedCount})`}
          className="relative [@media(pointer:coarse)]:size-11"
        >
          <Pin />
          {pinnedCount > 0 && (
            <span
              aria-hidden="true"
              className="fig absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-xs leading-none text-accent-ink"
            >
              {pinnedCount}
            </span>
          )}
        </Button>

        {/* Tắt thông báo: không kêu, không hiện thông báo, không tính vào số trên tiêu đề tab. */}
        <Button
          variant={muted ? "secondary" : "ghost"}
          size="icon"
          onClick={() => toggleMuted(conversationId)}
          aria-pressed={muted}
          title={muteLabel}
          // Nút bật/tắt (aria-pressed) giữ nhãn cố định; trình đọc màn hình tự đọc "pressed".
          aria-label="Mute conversation"
          className="[@media(pointer:coarse)]:size-11"
        >
          {muted ? <BellOff /> : <Bell />}
        </Button>

        <Button
          variant={detailsOpen ? "secondary" : "ghost"}
          size="icon"
          onClick={toggleDetails}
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
