"use client";

import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { openThread } from "@/hooks/useThread";
import { formatLastReply, formatReplyCount } from "@/lib/message-layout";
import type { Message } from "@/types/chat";

const MAX_AVATARS = 3;

export function ThreadButton({ message }: { message: Message }) {
  const { findMember } = useChatParticipants();
  const { thread } = message;
  if (!thread) return null;

  return (
    <button
      type="button"
      onClick={() => openThread(message.id)}
      className="mt-1 flex max-w-full cursor-pointer items-center gap-2 rounded-md py-0.5 pr-2 text-left text-xs hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(pointer:coarse)]:min-h-11"
    >
      <span aria-hidden="true" className="flex shrink-0 gap-0.5">
        {thread.userIds.slice(0, MAX_AVATARS).map((userId) => {
          const member = findMember(userId);
          return (
            <ChatAvatar
              key={userId}
              src={member.avatar}
              alt={member.name}
              size="xs"
            />
          );
        })}
      </span>
      <span className="shrink-0 font-semibold text-accent-2">
        {formatReplyCount(thread.replyCount)}
      </span>
      <span className="truncate text-muted">
        Last reply {formatLastReply(thread.lastReplyAt)}
      </span>
    </button>
  );
}
