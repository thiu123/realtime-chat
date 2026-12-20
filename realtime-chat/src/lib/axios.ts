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

/**
 * Client riêng để làm mới token. Không dùng `api` vì `api` có interceptor: refresh bị 401 mà vẫn
 * đi qua interceptor thì sẽ lại gọi refresh, vòng lặp vô hạn.
 */
const bareClient = axios.create({ baseURL, timeout: 10000 });

interface StoredAuth {
  accessToken: string | null;
  refreshToken: string | null;
}

/**
 * Đọc token từ auth-store (Zustand persist) trong localStorage, KHÔNG đọc từ state trong RAM.
 * Nhiều tab dùng chung một localStorage: tab khác có thể vừa làm mới token, và refresh token
 * chỉ dùng được một lần, nên luôn phải lấy giá trị mới nhất trước khi dùng.
 */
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

/**
 * Cầu nối sang auth.store. File này nằm ở tầng `lib` nên không được import store (sai chiều phụ
 * thuộc); thay vào đó store tự đăng ký ba hàm này khi được nạp (xem cuối `stores/auth.store.ts`).
 */
export interface SessionBridge {
  /** Đã có cặp token mới: lưu vào store. */
  onRefreshed: (auth: AuthResponse) => void;
  /** Tab khác vừa làm mới token: đọc lại store từ localStorage. */
  syncFromStorage: () => void;
  /** Phiên không cứu được nữa: xoá đăng nhập. */
  onExpired: () => void;
}

let bridge: SessionBridge | null = null;

export function registerSessionBridge(next: SessionBridge) {
  bridge = next;
}

/** Hết phiên thật sự: xoá đăng nhập rồi về trang đăng nhập. */
function expireSession() {
  bridge?.onExpired();

  if (typeof window === "undefined") return;
  const { pathname } = window.location;
  if (pathname === "/login" || pathname === "/signup") return;

  // Nằm ngoài React nên không có useRouter(). Tải lại hẳn trang cũng là điều mình muốn:
  // xoá sạch dữ liệu chat cũ trong RAM khi phiên không còn dùng được.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.href = "/login";
}

/** Lời gọi refresh đang chạy. Nhiều request cùng bị 401 một lúc thì chỉ gọi MỘT lần và chia sẻ kết quả. */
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

    // Mất mạng, bị giới hạn tốc độ (429), server lỗi: chưa chắc phiên đã hỏng nên GIỮ đăng nhập,
    // chỉ để request này thất bại. Lần sau thử lại.
    if (status === undefined || status === 429 || status >= 500) return null;

    // Bị từ chối (401...): có thể tab khác vừa xoay refresh token trước mình. Trong localStorage
    // lúc này đã là cặp token mới của tab đó thì dùng luôn, đừng đá người dùng ra.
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

/**
 * Làm mới access token bằng refresh token. Trả về access token mới, hoặc null nếu thất bại.
 * Dùng chung cho REST (interceptor bên dưới) và cho socket khi bị từ chối lúc kết nối.
 */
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

/** Các route đăng nhập/đăng ký/làm mới/đăng xuất: 401 ở đây nghĩa là sai thông tin, không phải token hết hạn. */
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

    // Token trong localStorage đã khác token request này gửi đi: tab khác vừa làm mới rồi,
    // dùng luôn mà không cần gọi refresh thêm lần nữa.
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
