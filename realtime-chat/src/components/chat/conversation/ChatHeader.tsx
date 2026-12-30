"use client";

import { Bell, BellOff, Info, Phone, Pin, Video } from "lucide-react";

import { ChannelIcon } from "@/components/chat/shared/ChannelIcon";
import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
import { Button } from "@/components/ui/button";
import { startCall } from "@/hooks/useCallActions";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { formatStatus } from "@/lib/utils";
import { useCallStore } from "@/stores/call.store";
import { useChatStore } from "@/stores/chat.store";
import { selectIsBlocked, useModerationStore } from "@/stores/moderation.store";
import {
  selectIsMuted,
  useNotificationStore,
} from "@/stores/notification.store";
import { useUiStore } from "@/stores/ui.store";

const CALL_ACTIONS = [
  { icon: Phone, label: "Voice call", video: false },
  { icon: Video, label: "Video call", video: true },
];

export function ChatHeader() {
  const { other: user, conversation } = useChatParticipants();
  const detailsOpen = useUiStore((state) => state.detailsOpen);
  const toggleDetails = useUiStore((state) => state.toggleDetails);
  const closeThread = useChatStore((state) => state.closeThread);
  const conversationId = useChatStore((state) => state.activeConversationId);
  const muted = useNotificationStore(selectIsMuted(conversationId));
  const toggleMuted = useNotificationStore((state) => state.toggleMuted);
  const pinnedCount = useChatStore((state) => state.pinnedMessages.length);
  const setPinnedDialogOpen = useUiStore((state) => state.setPinnedDialogOpen);
  const inCall = useCallStore((state) => state.call !== null);
  const isBlocked = useModerationStore(selectIsBlocked(user?.id));

  if (!conversation) return null;

  const callBlocker = inCall
    ? "You’re already in a call"
    : isBlocked
      ? "You blocked this person"
      : user && !user.online
        ? `${user.name} is offline`
        : null;

  const muteLabel = muted ? "Unmute conversation" : "Mute conversation";

  return (
    <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-rule px-5">
      <div className="flex min-w-0 items-center gap-3">
        {user ? (
          <ChatAvatar
            src={user.avatar}
            alt={user.name}
            size="md"
            online={user.online}
            surface="paper"
          />
        ) : (
          <ChannelIcon
            isPrivate={conversation.isPrivate}
            className="size-6 shrink-0 text-ink-2"
          />
        )}

        <div className="min-w-0">
          <h1 className="truncate text-lg leading-tight">{conversation.name}</h1>
          <p className="truncate text-xs text-muted">
            {user
              ? formatStatus(user) || (user.online ? "Online" : "Offline")
              : conversation.description ||
                `${conversation.members.length} members`}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-0.5">
        {user &&
          CALL_ACTIONS.map(({ icon: Icon, label, video }) => (
            <Button
              key={label}
              variant="ghost"
              size="icon"
              title={callBlocker ?? label}
              aria-label={label}
              disabled={callBlocker !== null}
              onClick={() => void startCall(video)}
              className="[@media(pointer:coarse)]:size-11"
            >
              <Icon />
            </Button>
          ))}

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

        <Button
          variant={muted ? "secondary" : "ghost"}
          size="icon"
          onClick={() => toggleMuted(conversationId)}
          aria-pressed={muted}
          title={muteLabel}
          aria-label="Mute conversation"
          className="[@media(pointer:coarse)]:size-11"
        >
          {muted ? <BellOff /> : <Bell />}
        </Button>

        <Button
          variant={detailsOpen ? "secondary" : "ghost"}
          size="icon"
          onClick={() => {
            closeThread();
            toggleDetails();
          }}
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
