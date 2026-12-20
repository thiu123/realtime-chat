import axios from "axios";

export function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    // NestJS trả mảng message khi ValidationPipe bắt lỗi nhiều field.
    if (Array.isArray(message)) return message.join(", ");
    if (typeof message === "string") return message;
  }

  // Lỗi thường (vd server từ chối event socket) lấy message; lỗi axios thì không vì "Network Error" khó hiểu.
  if (!axios.isAxiosError(error) && error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
