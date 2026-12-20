import { create } from "zustand";

import type { SavedItem } from "@/types/chat";

/**
 * Tin đã lưu để xem sau ("Save for later"). Riêng tư từng người: server chỉ trả của mình.
 * Tách khỏi chat.store vì danh sách này gồm tin của mọi đoạn chat, không chỉ đoạn đang mở.
 */

interface SavedState {
  /** Mới lưu lên đầu. */
  items: SavedItem[];
}

interface SavedActions {
  setItems: (items: SavedItem[]) => void;
  /** Thêm một tin vừa lưu lên đầu (bỏ bản trùng nếu có). */
  addItem: (item: SavedItem) => void;
  removeItem: (messageId: string) => void;
  /** Tin đã lưu vừa được sửa nội dung ở đâu đó: cập nhật dòng xem trước. */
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
      items: state.items.filter((item) => item.messageId !== messageId),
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

/** Tin này đã được lưu chưa? Trả về boolean ngay trong selector để dòng tin chỉ vẽ lại khi chính nó đổi. */
export const selectIsSaved = (messageId: string) => (state: SavedState) =>
  state.items.some((item) => item.messageId === messageId);
