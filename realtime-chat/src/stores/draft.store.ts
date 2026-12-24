import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { useChatStore } from "@/stores/chat.store";

const STORAGE_KEY = "draft-store";

interface DraftState {
  ownerId: string | null;
  drafts: Record<string, string>;
}

interface DraftStore extends DraftState {
  claim: (userId: string) => void;
  setDraft: (conversationId: string, text: string) => void;
  reset: () => void;
}

const initialState: DraftState = { ownerId: null, drafts: {} };

export const useDraftStore = create<DraftStore>()(
  persist(
    (set, get) => ({
      ...initialState,

      // Phiên hết hạn không đi qua nút đăng xuất, nên phải bỏ nháp của người trước ở đây.
      claim: (userId) => {
        if (get().ownerId !== userId) set({ ownerId: userId, drafts: {} });
      },

      setDraft: (conversationId, text) =>
        set((state) => {
          const drafts = { ...state.drafts };
          if (text) {
            drafts[conversationId] = text;
          } else {
            delete drafts[conversationId];
          }
          return { drafts };
        }),

      reset: () => set(initialState),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: ({ ownerId, drafts }) => ({ ownerId, drafts }),
    },
  ),
);

// Không đọc lại thì tab này sẽ ghi đè mất nháp vừa gõ ở tab khác.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) void useDraftStore.persist.rehydrate();
  });
}

export function useActiveDraft(): string {
  const conversationId = useChatStore((state) => state.activeConversationId);
  return useDraftStore((state) => state.drafts[conversationId] ?? "");
}
