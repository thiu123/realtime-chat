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
