"use client";

import { useCallback } from "react";

import { toUIConversation } from "@/lib/chat-mappers";
import { createOrGetConversation } from "@/services/chat.service";
import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";
import { useUiStore } from "@/stores/ui.store";

export function useStartChat() {
  const currentUserId = useAuthStore((state) => state.user?.id);
  const addConversation = useChatStore((state) => state.addConversation);
  const setActiveConversationId = useChatStore(
    (state) => state.setActiveConversationId,
  );
  const setMobileListOpen = useUiStore((state) => state.setMobileListOpen);

  return useCallback(
    async (participantId: string) => {
      if (!currentUserId) return;

      try {
        const conversation = await createOrGetConversation(participantId);
        const uiConversation = toUIConversation(conversation, currentUserId);

        addConversation(uiConversation);
        setActiveConversationId(uiConversation.id);
        setMobileListOpen(false);
      } catch (error) {
        console.error("Không mở được cuộc trò chuyện:", error);
      }
    },
    [currentUserId, addConversation, setActiveConversationId, setMobileListOpen],
  );
}
