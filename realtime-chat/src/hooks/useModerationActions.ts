import {
  blockUserRequest,
  reportUserRequest,
  unblockUserRequest,
} from "@/services/chat.service";
import { useModerationStore } from "@/stores/moderation.store";
import type { ReportReason } from "@/types/api";
import type { User } from "@/types/chat";

// Chặn / bỏ chặn / báo cáo. REST thành công mới đổi store. Lỗi được ném lên cho chỗ gọi hiển thị.

/** Chặn một người: hai bên không nhắn được cho nhau nữa (server từ chối ở cả hai chiều). */
export async function blockUser(user: User) {
  await blockUserRequest(user.id);
  useModerationStore.getState().addBlockedUser(user);
}

export async function unblockUser(userId: string) {
  await unblockUserRequest(userId);
  useModerationStore.getState().removeBlockedUser(userId);
}

export const reportUser = (payload: {
  userId: string;
  reason: ReportReason;
  details?: string;
  messageId?: string;
}) => reportUserRequest(payload);
