import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import { registerSessionBridge } from "@/lib/axios";
import type { AuthUser } from "@/types/api";

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  /** Dùng để xin access token mới khi cái cũ hết hạn (15 phút). Mỗi lần dùng được cấp cái mới. */
  refreshToken: string | null;
  _hasHydrated: boolean;
}

interface AuthActions {
  setAuth: (user: AuthUser, token: string, refreshToken: string) => void;
  /** Lưu cặp token mới (sau khi làm mới hoặc đổi mật khẩu), giữ nguyên thông tin user. */
  setTokens: (token: string, refreshToken: string) => void;
  clearAuth: () => void;
  setHasHydrated: (hasHydrated: boolean) => void;
  updateAvatar: (avatarUrl: string) => void;
  updateStatus: (statusEmoji: string, statusText: string) => void;
}

type AuthStore = AuthState & AuthActions;

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      _hasHydrated: false,

      // Nguồn duy nhất: Zustand persist (auth-store trong localStorage)
      setAuth: (user, token, refreshToken) => {
        set({ user, accessToken: token, refreshToken });
      },

      setTokens: (token, refreshToken) => {
        set({ accessToken: token, refreshToken });
      },

      clearAuth: () => {
        set({ user: null, accessToken: null, refreshToken: null });
      },

      // Cập nhật avatar trong store (để UI cập nhật ngay lập tức)
      updateAvatar: (avatarUrl) =>
        set((state) => ({
          user: state.user ? { ...state.user, avatar: avatarUrl } : null,
        })),

      // Cập nhật trạng thái cá nhân trong store (để menu và hộp thoại đổi ngay)
      updateStatus: (statusEmoji, statusText) =>
        set((state) => ({
          user: state.user ? { ...state.user, statusEmoji, statusText } : null,
        })),

      setHasHydrated: (hasHydrated) => set({ _hasHydrated: hasHydrated }),
    }),
    {
      name: "auth-store",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);

// Nối store với `lib/axios.ts`: lib không được import store, nên store tự đăng ký ba hàm này.
// Nhờ vậy khi interceptor làm mới được token (hoặc phiên hết hạn hẳn), store và localStorage
// cập nhật theo, và socket đọc được token mới.
registerSessionBridge({
  onRefreshed: (auth) => {
    // Server trả kèm user mới nhất (đổi tên, avatar ở tab khác...) nên lấy luôn.
    useAuthStore
      .getState()
      .setAuth(auth.user, auth.access_token, auth.refresh_token);
  },
  syncFromStorage: () => {
    void useAuthStore.persist.rehydrate();
  },
  onExpired: () => {
    useAuthStore.getState().clearAuth();
  },
});

// Tab khác đăng nhập / đăng xuất / xoay token thì tab này đọc lại, để không giữ token cũ trong RAM.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === "auth-store") {
      void useAuthStore.persist.rehydrate();
    }
  });
}
