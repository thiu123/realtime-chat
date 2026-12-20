import axios, { type InternalAxiosRequestConfig } from "axios";

import type { AuthResponse } from "@/types/api";

const baseURL = process.env.NEXT_PUBLIC_API_URL;

export const api = axios.create({
  baseURL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
  },
});

// Client riêng để refresh: dùng `api` thì 401 của refresh lại qua interceptor, vòng lặp vô hạn.
const bareClient = axios.create({ baseURL, timeout: 10000 });

interface StoredAuth {
  accessToken: string | null;
  refreshToken: string | null;
}

// Đọc từ localStorage chứ không từ RAM: tab khác có thể vừa làm mới token mà refresh token chỉ dùng được một lần.
function readStoredAuth(): StoredAuth {
  const empty = { accessToken: null, refreshToken: null };
  if (typeof window === "undefined") return empty;

  try {
    const raw = localStorage.getItem("auth-store");
    if (!raw) return empty;

    const state = JSON.parse(raw)?.state;
    return {
      accessToken: state?.accessToken ?? null,
      refreshToken: state?.refreshToken ?? null,
    };
  } catch {
    return empty;
  }
}

// Cầu nối: lib không được import store nên store tự đăng ký (xem cuối stores/auth.store.ts).
export interface SessionBridge {
  onRefreshed: (auth: AuthResponse) => void;
  syncFromStorage: () => void;
  onExpired: () => void;
}

let bridge: SessionBridge | null = null;

export function registerSessionBridge(next: SessionBridge) {
  bridge = next;
}

function expireSession() {
  bridge?.onExpired();

  if (typeof window === "undefined") return;
  const { pathname } = window.location;
  if (pathname === "/login" || pathname === "/signup") return;

  // Ngoài React nên không có useRouter; tải lại hẳn trang để xoá sạch dữ liệu chat trong RAM.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = "/login";
}

// Single-flight: nhiều request cùng 401 thì chỉ gọi refresh MỘT lần và chia sẻ kết quả.
let refreshing: Promise<string | null> | null = null;

async function runRefresh(): Promise<string | null> {
  const { refreshToken } = readStoredAuth();
  if (!refreshToken) {
    expireSession();
    return null;
  }

  try {
    const { data } = await bareClient.post<AuthResponse>("/auth/refresh", {
      refreshToken,
    });
    bridge?.onRefreshed(data);
    return data.access_token;
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;

    // Mất mạng / 429 / server lỗi: chưa chắc phiên đã hỏng nên giữ đăng nhập, chỉ request này thất bại.
    if (status === undefined || status === 429 || status >= 500) return null;

    // Bị từ chối: có thể tab khác vừa xoay refresh token, localStorage đã là cặp mới thì dùng luôn.
    const latest = readStoredAuth();
    if (
      latest.refreshToken &&
      latest.refreshToken !== refreshToken &&
      latest.accessToken
    ) {
      bridge?.syncFromStorage();
      return latest.accessToken;
    }

    expireSession();
    return null;
  }
}

export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= runRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

api.interceptors.request.use(
  (config) => {
    const { accessToken } = readStoredAuth();
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// 401 ở các route này là sai thông tin, không phải token hết hạn.
const AUTH_ROUTES_WITHOUT_REFRESH = /^\/auth\/(login|signup|refresh|logout)/;

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original: RetriableConfig | undefined = error.config;

    const shouldTryRefresh =
      error.response?.status === 401 &&
      original !== undefined &&
      !original._retried && // chỉ thử lại một lần, tránh vòng lặp nếu token mới vẫn bị từ chối
      !AUTH_ROUTES_WITHOUT_REFRESH.test(original.url ?? "");

    if (!shouldTryRefresh) return Promise.reject(error);

    original._retried = true;

    // Token trong localStorage khác token request đã gửi: tab khác vừa làm mới, dùng luôn.
    const sentWith = String(original.headers.Authorization ?? "");
    const { accessToken: stored } = readStoredAuth();

    const token =
      stored && `Bearer ${stored}` !== sentWith
        ? stored
        : await refreshAccessToken();

    if (!token) return Promise.reject(error);

    original.headers.Authorization = `Bearer ${token}`;
    return api(original);
  },
);
