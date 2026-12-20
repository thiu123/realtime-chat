export type Theme = "light" | "dark" | "system";

export const THEME_STORAGE_KEY = "theme-store";

export function isDarkTheme(theme: Theme): boolean {
  if (theme === "system") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  return theme === "dark";
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", isDarkTheme(theme));
}

// Chạy NGAY trong <head> trước khi React khởi động, nếu không chế độ tối sẽ chớp trang sáng mỗi lần tải. Là chuỗi JS thuần nên phải khớp isDarkTheme và JSON của zustand persist.
export const THEME_INIT_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)})||"{}").state;var t=s&&s.theme;var d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d)}catch(e){}})()`;
