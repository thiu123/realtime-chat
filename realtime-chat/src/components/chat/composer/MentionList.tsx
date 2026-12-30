"use client";

import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
import { insertMention, useMentionSuggestions } from "@/hooks/useMentions";
import { cn } from "@/lib/utils";
import { useUiStore } from "@/stores/ui.store";

export function MentionList({ draftKey }: { draftKey: string }) {
  const members = useMentionSuggestions(draftKey);
  const activeIndex = useUiStore((state) => state.mention?.index ?? 0);
  const setMentionIndex = useUiStore((state) => state.setMentionIndex);

  if (members.length === 0) return null;

  return (
    <ul
      id="mention-list"
      role="listbox"
      aria-label="Mention a member"
      className="absolute bottom-full left-0 z-20 mb-1 max-h-64 w-72 max-w-full overflow-y-auto rounded-card border border-rule-2 bg-cotton p-1 shadow-lg"
    >
      {members.map((member, index) => (
        <li
          key={member.id}
          id={`mention-option-${index}`}
          role="option"
          aria-selected={index === activeIndex}
          // preventDefault để ô soạn không mất focus trước khi chèn.
          onMouseDown={(event) => event.preventDefault()}
          onMouseEnter={() => setMentionIndex(index)}
          onClick={() => insertMention(member.name)}
          className={cn(
            "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-ink",
            index === activeIndex && "bg-row-hover",
          )}
        >
          <ChatAvatar src={member.avatar} alt={member.name} size="xs" />
          <span className="truncate">{member.name}</span>
        </li>
      ))}
    </ul>
  );
}
