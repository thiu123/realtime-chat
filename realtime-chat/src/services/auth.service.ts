import { api } from "@/lib/axios";
import type { AuthResponse } from "@/types/api";

export const login = async (payload: {
  email: string;
  password: string;
}): Promise<AuthResponse> => {
  const response = await api.post<AuthResponse>("/auth/login", payload);
  return response.data;
};

export const signup = async (payload: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> => {
  const response = await api.post<AuthResponse>("/auth/signup", payload);
  return response.data;
};

// Không cần access token (có thể đã hết hạn lúc đăng xuất); lỗi mạng thì client vẫn xoá phiên.
export const logout = async (refreshToken: string): Promise<void> => {
  await api.post("/auth/logout", { refreshToken });
};

// Server thu hồi mọi refresh token cũ và trả cặp mới, nên phải lưu cặp mới vào store.
export const changePassword = async (payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<AuthResponse> => {
  const response = await api.patch<AuthResponse>("/auth/password", payload);
  return response.data;
};

export const deleteAccount = async (password: string): Promise<void> => {
  await api.delete("/auth/account", { data: { password } });
};
