"use client";

import { useEffect } from "react";

import { applyTheme } from "@/lib/theme";
import { useThemeStore } from "@/stores/theme.store";

/** Lần tải đầu đã có class đúng nhờ THEME_INIT_SCRIPT; component này lo các lần đổi sau. */
export function ThemeSync() {
  const theme = useThemeStore((state) => state.theme);

  useEffect(() => {
    applyTheme(theme);

    if (theme !== "system") return;

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => applyTheme(theme);

    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, [theme]);

  return null;
}
