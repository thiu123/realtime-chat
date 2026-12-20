"use client";

import { SmilePlus } from "lucide-react";

import { ReactionPicker } from "./ReactionPicker";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { toggleReaction } from "@/hooks/useChatActions";
import { cn } from "@/lib/utils";
import type { Message } from "@/types/chat";

function describeReactors(
  userIds: string[],
  currentUserId: string,
  names: Record<string, string>,
): string {
  const labels = [...userIds]
    .sort((a, b) => Number(b === currentUserId) - Number(a === currentUserId))
    .map((id) => names[id] ?? "Someone");

  if (labels.length <= 1) return labels.join("");

  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

export function ReactionBar({ message }: { message: Message }) {
  const { me, conversation } = useChatParticipants();
  if (!me) return null;

  const names: Record<string, string> = {};
  for (const member of conversation?.members ?? []) {
    names[member.id] = member.name;
  }
  names[me.id] = "You";

  return (
    <div
      role="group"
      aria-label="Reactions"
      className="mt-1 flex flex-wrap items-center gap-1"
    >
      {message.reactions.map(({ emoji, userIds }) => {
        const reactedByMe = userIds.includes(me.id);
        const who = describeReactors(userIds, me.id, names);
        const count = userIds.length;

        return (
          <button
            key={emoji}
            type="button"
            onClick={() => toggleReaction(message.id, emoji)}
            aria-pressed={reactedByMe}
            aria-label={`${emoji} ${count}, reacted by ${who}`}
            title={`${who} reacted with ${emoji}`}
            className={cn(
              "inline-flex h-6 cursor-pointer items-center gap-1 rounded-full border px-2 text-xs transition-colors duration-[var(--dur-micro)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(pointer:coarse)]:h-8",
              reactedByMe
                ? "border-accent-2 bg-paper-2 text-ink"
                : "border-rule bg-cotton text-ink-2 hover:bg-paper-2",
            )}
          >
            <span aria-hidden="true" className="text-sm leading-none">
              {emoji}
            </span>
            <span aria-hidden="true" className="fig">
              {count}
            </span>
          </button>
        );
      })}

      <ReactionPicker messageId={message.id}>
        <button
          type="button"
          title="Add reaction"
          aria-label="Add reaction"
          className={cn(
            "inline-flex h-6 w-8 cursor-pointer items-center justify-center rounded-full border border-rule bg-cotton text-muted transition-[opacity,background-color,color] duration-[var(--dur-micro)] hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-10",
            // Hiện khi rê chuột / Tab vào tin, hoặc khi bảng đang mở (focus nằm ngoài tin nhắn).
            "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100",
          )}
        >
          <SmilePlus aria-hidden="true" className="size-3.5" />
        </button>
      </ReactionPicker>
    </div>
  );
}
