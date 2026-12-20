"use client";

import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";

/**
 * Hai người trong đoạn chat 1-1 đang mở: mình (`me`) và người kia (`other`).
 * Có thể là undefined trong lúc chưa đăng nhập xong hoặc chưa chọn đoạn chat nào.
 *
 * Gom vào một hook vì dòng tin, chip reaction, ô nhập tin... đều cần biết "ai là ai",
 * và tự đọc store thì không ai phải chuyền thông tin này xuống qua props.
 */
export function useChatParticipants() {
  const me = useAuthStore((state) => state.user) ?? undefined;
  const other = useChatStore((state) => state.activeConversation()?.user);

  return { me, other };
}
