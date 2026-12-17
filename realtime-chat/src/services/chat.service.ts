import { api } from "@/lib/axios";
import type { ApiConversation, ApiMessagePage, ApiUser } from "@/types/api";

/**
 * Các lời gọi REST API tới backend NestJS.
 * File này chỉ lo "gọi API và trả dữ liệu về", không chứa logic giao diện.
 */

/** Danh sách tất cả người dùng, để chọn người muốn nhắn tin. */
export const getUsers = async (): Promise<ApiUser[]> => {
  const response = await api.get<ApiUser[]>("/users");
  return response.data;
};

/** Danh sách cuộc trò chuyện của một người, kèm số tin chưa đọc. */
export const getConversations = async (
  userId: string,
): Promise<ApiConversation[]> => {
  const response = await api.get<ApiConversation[]>("/conversations", {
    params: { userId },
  });
  return response.data;
};

export const getConversation = async (
  conversationId: string,
): Promise<ApiConversation> => {
  const response = await api.get<ApiConversation>(
    `/conversations/${conversationId}`,
  );
  return response.data;
};

/** Lấy cuộc trò chuyện giữa 2 người; backend tự tạo mới nếu chưa có. */
export const createOrGetConversation = async (
  userId: string,
  participantId: string,
): Promise<ApiConversation> => {
  const response = await api.post<ApiConversation>("/conversations", {
    userId,
    participantId,
  });
  return response.data;
};

/** Số tin tải mỗi lần: lần mở cuộc trò chuyện và mỗi lần cuộn lên đọc tiếp. */
export const MESSAGE_PAGE_SIZE = 30;

/**
 * Một trang lịch sử tin nhắn (cũ -> mới).
 * @param before id của tin CŨ NHẤT đang có; bỏ trống thì lấy các tin mới nhất.
 */
export const getMessages = async (
  conversationId: string,
  before?: string,
): Promise<ApiMessagePage> => {
  const response = await api.get<ApiMessagePage>(
    `/messages/conversation/${conversationId}`,
    { params: { before, limit: MESSAGE_PAGE_SIZE } },
  );
  return response.data;
};

/**
 * Đổi ảnh đại diện.
 * @param avatarBase64 chuỗi base64, ví dụ "data:image/png;base64,..."
 */
export const updateUserAvatar = async (
  userId: string,
  avatarBase64: string,
): Promise<ApiUser> => {
  const response = await api.patch<ApiUser>(`/users/${userId}/avatar`, {
    avatar: avatarBase64,
  });
  return response.data;
};
