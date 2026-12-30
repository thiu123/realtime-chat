import { create } from "zustand";

import type { SavedItem } from "@/types/chat";

interface SavedState {
  items: SavedItem[];
}

interface SavedActions {
  setItems: (items: SavedItem[]) => void;
  addItem: (item: SavedItem) => void;
  removeItem: (messageId: string) => void;
  patchContent: (messageId: string, content: string) => void;
  reset: () => void;
}

export const useSavedStore = create<SavedState & SavedActions>((set) => ({
  items: [],

  setItems: (items) => set({ items }),

  addItem: (item) =>
    set((state) => ({
      items: [
        item,
        ...state.items.filter((existing) => existing.messageId !== item.messageId),
      ],
    })),

  removeItem: (messageId) =>
    set((state) => ({
      items: state.items.filter(
        (item) =>
          item.messageId !== messageId && item.message.threadId !== messageId,
      ),
    })),

  patchContent: (messageId, content) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.messageId === messageId
          ? { ...item, message: { ...item.message, content } }
          : item,
      ),
    })),

  reset: () => set({ items: [] }),
}));

// Trả boolean trong selector để dòng tin chỉ vẽ lại khi chính nó đổi.
export const selectIsSaved = (messageId: string) => (state: SavedState) =>
  state.items.some((item) => item.messageId === messageId);
