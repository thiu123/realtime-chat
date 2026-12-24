"use client";

import { useChatParticipants } from "@/hooks/useChatParticipants";
import { filterByName, findMentionQuery } from "@/lib/mentions";
import { useChatStore } from "@/stores/chat.store";
import { useDraftStore } from "@/stores/draft.store";
import { useUiStore } from "@/stores/ui.store";
import type { User } from "@/types/chat";

export function useMentionSuggestions(): User[] {
  const { me, conversation, isChannel } = useChatParticipants();
  const query = useUiStore((state) => state.mention?.query);

  if (!conversation || !isChannel || query === undefined) return [];

  return filterByName(
    conversation.members.filter((member) => member.id !== me?.id),
    query,
  );
}

export function updateMentionQuery(textarea: HTMLTextAreaElement) {
  useUiStore
    .getState()
    .setMention(findMentionQuery(textarea.value, textarea.selectionStart));
}

export function insertMention(name: string) {
  const { mention, setMention } = useUiStore.getState();
  if (!mention) return;

  const { activeConversationId } = useChatStore.getState();
  const { drafts, setDraft } = useDraftStore.getState();
  const text = drafts[activeConversationId] ?? "";
  const inserted = `@${name} `;
  const rest = text.slice(mention.start + 1 + mention.query.length);

  setDraft(activeConversationId, text.slice(0, mention.start) + inserted + rest);
  setMention(null);

  // Ô soạn là controlled: phải đợi React ghi giá trị mới rồi mới đặt được con trỏ.
  const textarea = document.activeElement;
  if (textarea instanceof HTMLTextAreaElement) {
    const caret = mention.start + inserted.length;
    requestAnimationFrame(() => textarea.setSelectionRange(caret, caret));
  }
}
