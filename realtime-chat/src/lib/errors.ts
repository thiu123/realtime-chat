import axios from "axios";

/**
 * Lấy thông báo lỗi dễ đọc từ một lỗi bất kỳ.
 *
 * Viết hàm này để không phải dùng `catch (error: any)` rồi mò
 * `error.response.data.message` ở khắp nơi — vừa lặp code vừa mất type safety.
 */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    // NestJS trả về mảng message khi ValidationPipe bắt lỗi nhiều field.
    if (Array.isArray(message)) return message.join(", ");
    if (typeof message === "string") return message;
  }

  // Lỗi thường (không phải của axios), ví dụ server từ chối một sự kiện socket kèm câu báo lỗi.
  // Lỗi axios thì KHÔNG lấy `error.message` ("Network Error"...) vì nó khó hiểu với người dùng.
  if (!axios.isAxiosError(error) && error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}
