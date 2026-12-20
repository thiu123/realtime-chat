import { api } from "@/lib/axios";
import type { AuthResponse } from "@/types/api";

/** Đăng nhập bằng email + mật khẩu, trả về user và access token. */
export const login = async (payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> => {
  const response = await api.post<AuthResponse>("/auth/login", payload);
  return response.data;
};

/** Tạo tài khoản mới. */
export const signup = async (payload: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> => {
  const response = await api.post<AuthResponse>("/auth/signup", payload);
  return response.data;
};

/**
 * Đăng xuất: báo server huỷ refresh token để nó không dùng lại được nữa.
 * Route này không cần access token (access token có thể đã hết hạn lúc bấm đăng xuất).
 * Lỗi mạng cũng không sao: phía client vẫn xoá phiên, token tự hết hạn sau 30 ngày.
 */
export const logout = async (refreshToken: string): Promise<void> => {
  await api.post("/auth/logout", { refreshToken });
};

/**
 * Đổi mật khẩu. Server thu hồi mọi refresh token cũ (đăng xuất các thiết bị khác) và trả cặp token
 * mới cho phiên này, nên phải lưu cặp mới vào store.
 */
export const changePassword = async (payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<AuthResponse> => {
  const response = await api.patch<AuthResponse>("/auth/password", payload);
  return response.data;
};
