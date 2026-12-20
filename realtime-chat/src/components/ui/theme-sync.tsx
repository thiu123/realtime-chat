"use client";

import { useEffect } from "react";

import { applyTheme } from "@/lib/theme";
import { useThemeStore } from "@/stores/theme.store";

/**
 * Giữ class "dark" trên <html> khớp với lựa chọn của người dùng. Không vẽ gì ra màn hình.
 * Đặt MỘT lần ở layout để cả trang đăng nhập lẫn trang chat đều theo chủ đề.
 *
 * Lần tải đầu tiên đã có class đúng nhờ THEME_INIT_SCRIPT; component này lo các lần đổi sau đó,
 * và với "system" thì lắng nghe người dùng đổi chế độ tối của hệ điều hành khi đang mở trang.
 */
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
