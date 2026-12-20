import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { THEME_STORAGE_KEY, type Theme } from "@/lib/theme";

interface ThemeStore {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

/** Lựa chọn chủ đề của người dùng, nhớ lại ở lần mở sau. Mặc định theo hệ điều hành. */
export const useThemeStore = create<ThemeStore>()(
  persist(
    (set) => ({
      theme: "system",
      setTheme: (theme) => set({ theme }),
    }),
    {
      name: THEME_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
    },
  ),
);
