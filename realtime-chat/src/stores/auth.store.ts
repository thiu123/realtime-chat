import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import type { AuthUser } from "@/types/api";

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  _hasHydrated: boolean;
}

interface AuthActions {
  setAuth: (user: AuthUser, token: string) => void;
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
      _hasHydrated: false,

      // Nguồn duy nhất: Zustand persist (auth-store trong localStorage)
      setAuth: (user, token) => {
        set({ user, accessToken: token });
      },

      clearAuth: () => {
        set({ user: null, accessToken: null });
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
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
