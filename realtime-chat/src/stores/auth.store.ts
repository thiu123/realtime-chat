import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

import { registerSessionBridge } from "@/lib/axios";
import type { AuthUser } from "@/types/api";

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  _hasHydrated: boolean;
}

interface AuthActions {
  setAuth: (user: AuthUser, token: string, refreshToken: string) => void;
  setTokens: (token: string, refreshToken: string) => void;
  clearAuth: () => void;
  setHasHydrated: (hasHydrated: boolean) => void;
  updateProfile: (name: string, avatar: string) => void;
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

      setAuth: (user, token, refreshToken) => {
        set({ user, accessToken: token, refreshToken });
      },

      setTokens: (token, refreshToken) => {
        set({ accessToken: token, refreshToken });
      },

      clearAuth: () => {
        set({ user: null, accessToken: null, refreshToken: null });
      },

      updateProfile: (name, avatar) =>
        set((state) => ({
          user: state.user ? { ...state.user, name, avatar } : null,
        })),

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

// Cầu nối: lib/axios không được import store nên store tự đăng ký các hàm này.
registerSessionBridge({
  onRefreshed: (auth) => {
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
