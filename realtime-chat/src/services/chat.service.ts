import { api } from "@/lib/axios";
import type {
  ApiBookmark,
  ApiConversation,
  ApiMessage,
  ApiMessagePage,
  ApiMessageSearchResult,
  ApiUploadResult,
  ApiUser,
  ReportReason,
} from "@/types/api";

/**
 * Các lời gọi REST API tới backend NestJS.
 * File này chỉ lo "gọi API và trả dữ liệu về", không chứa logic giao diện.
 */

/** Danh sách tất cả người dùng, để chọn người muốn nhắn tin. */
export const getUsers = async (): Promise<ApiUser[]> => {
  const response = await api.get<ApiUser[]>("/users");
  return response.data;
};

/**
 * Danh sách cuộc trò chuyện CỦA MÌNH, kèm số tin chưa đọc.
 * Không gửi userId: backend tự biết mình là ai nhờ token trong header.
 */
export const getConversations = async (): Promise<ApiConversation[]> => {
  const response = await api.get<ApiConversation[]>("/conversations");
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

/** Lấy cuộc trò chuyện giữa mình và `participantId`; backend tự tạo mới nếu chưa có. */
export const createOrGetConversation = async (
  participantId: string,
): Promise<ApiConversation> => {
  const response = await api.post<ApiConversation>("/conversations", {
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

/**
 * Tìm tin nhắn theo nội dung, trong mọi đoạn chat của mình (hoặc chỉ một đoạn nếu có `conversationId`).
 * Kết quả mới nhất lên đầu. `signal` để huỷ request cũ khi người dùng gõ tiếp.
 */
export const searchMessages = async (
  query: string,
  options: { conversationId?: string; limit?: number; signal?: AbortSignal } = {},
): Promise<ApiMessage[]> => {
  const { conversationId, limit, signal } = options;
  const response = await api.get<ApiMessageSearchResult>("/messages/search", {
    params: { q: query, conversationId, limit },
    signal,
  });
  return response.data.messages;
};

/** Tin đã ghim của một đoạn chat, ghim mới nhất lên đầu. */
export const getPinnedMessages = async (
  conversationId: string,
): Promise<ApiMessage[]> => {
  const response = await api.get<ApiMessage[]>(
    `/messages/conversation/${conversationId}/pinned`,
  );
  return response.data;
};

/**
 * Tải một file (ảnh hoặc tài liệu) lên server, trả về đường dẫn để gửi kèm tin nhắn.
 *
 * Phải đặt Content-Type là multipart/form-data cho riêng lời gọi này: `api` mặc định là JSON, và với
 * dữ liệu FormData axios sẽ biến nó thành JSON nếu thấy header JSON. Đặt lại thì axios để trình duyệt
 * tự thêm "boundary". Timeout dài hơn mặc định (10 giây) vì file có thể tới 10 MB.
 */
export const uploadFile = async (
  file: File,
  options: { onProgress?: (percent: number) => void; signal?: AbortSignal } = {},
): Promise<ApiUploadResult> => {
  const formData = new FormData();
  formData.append("file", file);

  const response = await api.post<ApiUploadResult>("/uploads", formData, {
    headers: { "Content-Type": "multipart/form-data" },
    timeout: 120_000,
    signal: options.signal,
    onUploadProgress: (event) => {
      if (event.total) {
        options.onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    },
  });
  return response.data;
};

// --- Tin đã lưu (bookmark), riêng tư từng người ---------------------------------

export const getBookmarks = async (): Promise<ApiBookmark[]> => {
  const response = await api.get<{ bookmarks: ApiBookmark[] }>("/bookmarks");
  return response.data.bookmarks;
};

export const addBookmark = async (
  messageId: string,
): Promise<{ messageId: string; createdAt: string }> => {
  const response = await api.put<{ messageId: string; createdAt: string }>(
    `/bookmarks/${messageId}`,
  );
  return response.data;
};

export const removeBookmark = async (messageId: string): Promise<void> => {
  await api.delete(`/bookmarks/${messageId}`);
};

// --- Chặn / báo cáo ------------------------------------------------------------

/** Những người mình đã chặn. */
export const getBlockedUsers = async (): Promise<ApiUser[]> => {
  const response = await api.get<ApiUser[]>("/moderation/blocks");
  return response.data;
};

export const blockUserRequest = async (userId: string): Promise<void> => {
  await api.put(`/moderation/blocks/${userId}`);
};

export const unblockUserRequest = async (userId: string): Promise<void> => {
  await api.delete(`/moderation/blocks/${userId}`);
};

export const reportUserRequest = async (payload: {
  userId: string;
  reason: ReportReason;
  details?: string;
  messageId?: string;
}): Promise<void> => {
  await api.post("/moderation/reports", payload);
};
