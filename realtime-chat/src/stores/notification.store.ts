import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface NotificationStore {
  /** Bật thông báo của hệ điều hành. Chỉ có tác dụng khi trình duyệt đã được cấp quyền. */
  desktopEnabled: boolean;
  /** Phát tiếng "ping" khi có tin mới mà người dùng chưa nhìn thấy. */
  soundEnabled: boolean;
  /**
   * Các đoạn chat đã tắt thông báo: conversationId -> true.
   * Dùng object thay vì mảng để tra "đoạn này có bị tắt không" nhanh và selector trả về boolean.
   */
  mutedConversations: Record<string, true>;
  setDesktopEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  /** Tắt thông báo nếu đang bật, bật lại nếu đang tắt. */
  toggleMuted: (conversationId: string) => void;
}

/**
 * Tuỳ chọn thông báo, nhớ lại ở lần mở sau (localStorage).
 * Thông báo hệ điều hành mặc định TẮT vì trình duyệt chỉ cho xin quyền sau một cú bấm của người dùng
 * (xem mục trong CurrentUserMenu); âm thanh mặc định bật.
 *
 * Đoạn chat bị tắt thông báo: không kêu, không hiện thông báo, không tính vào số trên tiêu đề tab.
 * Số tin chưa đọc vẫn được đếm (hiện mờ ở sidebar) để mở ra vẫn biết có tin mới.
 */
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

/** Selector: đoạn chat này có đang bị tắt thông báo không. */
export const selectIsMuted =
  (conversationId: string) => (state: NotificationStore) =>
    Boolean(state.mutedConversations[conversationId]);
