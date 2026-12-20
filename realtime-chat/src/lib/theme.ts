/**
 * Chủ đề giao diện: sáng / tối / theo hệ điều hành.
 * Chế độ tối được bật bằng class "dark" trên thẻ <html> (token màu nằm ở app/dark.css).
 */

export type Theme = "light" | "dark" | "system";

/** Khoá localStorage của zustand persist trong stores/theme.store.ts. */
export const THEME_STORAGE_KEY = "theme-store";

/** Tối thật sự hay không, sau khi đã đổi "system" thành lựa chọn của hệ điều hành. */
export function isDarkTheme(theme: Theme): boolean {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  return theme === "dark";
}

/** Bật/tắt class "dark" trên <html>. */
export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", isDarkTheme(theme));
}

/**
 * Chạy NGAY khi trình duyệt đọc <head>, trước khi vẽ trang và trước khi React khởi động.
 * Nếu đợi React rồi mới thêm class "dark" thì người dùng chế độ tối sẽ thấy trang sáng
 * chớp lên một nhịp mỗi lần tải lại. Vì chạy ngoài React nên đây là chuỗi JS thuần,
 * logic phải khớp `isDarkTheme` ở trên và định dạng JSON của zustand persist.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)})||"{}").state;var t=s&&s.theme;var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;
