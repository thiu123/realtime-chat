"use client";

import { CornerUpLeft } from "lucide-react";

import { jumpToMessage } from "@/hooks/useJumpToMessage";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { getSnippetText } from "@/lib/chat-mappers";
import { useChatStore } from "@/stores/chat.store";
import type { Message } from "@/types/chat";

export function ReplyQuote({ message }: { message: Message }) {
  const { findMember } = useChatParticipants();
  const conversationId = useChatStore((state) => state.activeConversationId);
  const { replyTo } = message;

  if (!replyTo) {
    return (
      <p className="mb-0.5 flex items-center gap-1.5 border-l-2 border-rule pl-2 text-xs text-muted italic">
        <CornerUpLeft aria-hidden="true" className="size-3 shrink-0" />
        Original message was deleted
      </p>
    );
  }

  return (
    <button
      type="button"
      onClick={() => jumpToMessage(conversationId, replyTo.id)}
      title="Jump to original message"
      className="mb-0.5 flex max-w-full cursor-pointer items-center gap-1.5 border-l-2 border-accent-2 pl-2 text-left text-xs text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      <span className="shrink-0 font-semibold text-ink">
        {findMember(replyTo.senderId).name}
      </span>
      <span className="truncate">{getSnippetText(replyTo)}</span>
    </button>
  );
}
