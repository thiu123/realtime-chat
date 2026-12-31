import { api } from "@/lib/axios";
import type {
  ApiBookmark,
  ApiChannelSummary,
  ApiConversation,
  ApiMessage,
  ApiMessagePage,
  ApiMessageSearchResult,
  ApiUploadResult,
  ApiUser,
  ReportReason,
} from "@/types/api";

export const getUsers = async (): Promise<ApiUser[]> => {
  const response = await api.get<ApiUser[]>("/users");
  return response.data;
};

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

export const createOrGetConversation = async (
  participantId: string,
): Promise<ApiConversation> => {
  const response = await api.post<ApiConversation>("/conversations", {
    participantId,
  });
  return response.data;
};

export const getPublicChannels = async (): Promise<ApiChannelSummary[]> => {
  const response = await api.get<ApiChannelSummary[]>("/conversations/channels");
  return response.data;
};

export const createChannelRequest = async (payload: {
  name: string;
  description?: string;
  isPrivate?: boolean;
}): Promise<ApiConversation> => {
  const response = await api.post<ApiConversation>(
    "/conversations/channels",
    payload,
  );
  return response.data;
};

export const updateChannelRequest = async (
  conversationId: string,
  payload: { name?: string; description?: string },
): Promise<ApiConversation> => {
  const response = await api.patch<ApiConversation>(
    `/conversations/${conversationId}`,
    payload,
  );
  return response.data;
};

export const joinChannelRequest = async (
  conversationId: string,
): Promise<ApiConversation> => {
  const response = await api.post<ApiConversation>(
    `/conversations/${conversationId}/join`,
  );
  return response.data;
};

export const leaveChannelRequest = async (
  conversationId: string,
): Promise<void> => {
  await api.post(`/conversations/${conversationId}/leave`);
};

export const addChannelMembersRequest = async (
  conversationId: string,
  userIds: string[],
): Promise<ApiConversation> => {
  const response = await api.post<ApiConversation>(
    `/conversations/${conversationId}/members`,
    { userIds },
  );
  return response.data;
};

export const removeChannelMemberRequest = async (
  conversationId: string,
  userId: string,
): Promise<ApiConversation> => {
  const response = await api.delete<ApiConversation>(
    `/conversations/${conversationId}/members/${userId}`,
  );
  return response.data;
};

export const setChannelAdminRequest = async (
  conversationId: string,
  userId: string,
  isAdmin: boolean,
): Promise<ApiConversation> => {
  const url = `/conversations/${conversationId}/admins/${userId}`;
  const response = isAdmin
    ? await api.put<ApiConversation>(url)
    : await api.delete<ApiConversation>(url);
  return response.data;
};

export const deleteConversationRequest = async (
  conversationId: string,
): Promise<void> => {
  await api.delete(`/conversations/${conversationId}`);
};

export const MESSAGE_PAGE_SIZE = 30;

export const getMessages = async (
  conversationId: string,
  before?: string,
  limit = MESSAGE_PAGE_SIZE,
): Promise<ApiMessagePage> => {
  const response = await api.get<ApiMessagePage>(
    `/messages/conversation/${conversationId}`,
    { params: { before, limit } },
  );
  return response.data;
};

// Phần tử đầu là tin gốc, sau đó là các tin trả lời cũ -> mới.
export const getThread = async (rootId: string): Promise<ApiMessage[]> => {
  const response = await api.get<ApiMessage[]>(`/messages/${rootId}/thread`);
  return response.data;
};

// before = lastReplyAt của thread cuối cùng đang có, để lấy trang tiếp theo.
export const getJoinedThreads = async (before?: string) => {
  const response = await api.get<{ threads: ApiMessage[]; hasMore: boolean }>(
    "/messages/threads",
    { params: { before } },
  );
  return response.data;
};

// avatar là đường dẫn uploadFile trả về; chuỗi rỗng để gỡ ảnh.
export const updateUserProfile = async (
  userId: string,
  changes: { name?: string; avatar?: string },
): Promise<ApiUser> => {
  const response = await api.patch<ApiUser>(`/users/${userId}`, changes);
  return response.data;
};

export const searchMessages = async (
  query: string,
  options: { before?: string; signal?: AbortSignal } = {},
): Promise<ApiMessageSearchResult> => {
  const { before, signal } = options;
  const response = await api.get<ApiMessageSearchResult>("/messages/search", {
    params: { q: query, before },
    signal,
  });
  return response.data;
};

export const getPinnedMessages = async (
  conversationId: string,
): Promise<ApiMessage[]> => {
  const response = await api.get<ApiMessage[]>(
    `/messages/conversation/${conversationId}/pinned`,
  );
  return response.data;
};

// Đặt lại Content-Type: api mặc định là JSON nên axios sẽ biến FormData thành JSON. Timeout dài vì file tới 10 MB.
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
