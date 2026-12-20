"use client";

import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";
import type { User } from "@/types/chat";

type Member = Pick<User, "id" | "name"> & { avatar?: string };

const FORMER_MEMBER = { name: "Former member", avatar: "" };

// `other` chỉ có ở chat 1-1; ở channel dùng `findMember` để tra người gửi theo id.
export function useChatParticipants() {
  const me = useAuthStore((state) => state.user) ?? undefined;
  const conversation = useChatStore((state) => state.activeConversation());

  const findMember = (userId: string): Member => {
    if (userId === me?.id) return me;
    return (
      conversation?.members.find((member) => member.id === userId) ?? {
        id: userId,
        ...FORMER_MEMBER,
      }
    );
  };

  return {
    me,
    other: conversation?.user,
    conversation,
    isChannel: conversation?.type === "channel",
    findMember,
  };
}
