import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface NotificationStore {
  desktopEnabled: boolean;
  soundEnabled: boolean;
  // Object thay vì mảng để selector trả về boolean.
  mutedConversations: Record<string, true>;
  setDesktopEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  toggleMuted: (conversationId: string) => void;
}

// Thông báo hệ điều hành mặc định tắt: trình duyệt chỉ cho xin quyền sau thao tác của người dùng.
export const useNotificationStore = create<NotificationStore>()(
  persist(
    (set) => ({
      desktopEnabled: false,
      soundEnabled: true,
      mutedConversations: {},
      setDesktopEnabled: (desktopEnabled) => set({ desktopEnabled }),
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      toggleMuted: (conversationId) =>
        set((state) => {
          const mutedConversations = { ...state.mutedConversations };
          if (mutedConversations[conversationId]) {
            delete mutedConversations[conversationId];
          } else {
            mutedConversations[conversationId] = true;
          }
          return { mutedConversations };
        }),
    }),
    {
      name: "notification-store",
      storage: createJSONStorage(() => localStorage),
    },
  ),
);

export const selectIsMuted =
  (conversationId: string) => (state: NotificationStore) =>
    Boolean(state.mutedConversations[conversationId]);
