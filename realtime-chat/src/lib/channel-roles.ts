import type { Conversation } from "@/types/chat";

export const isChannelAdmin = (
  conversation: Pick<Conversation, "adminIds">,
  userId?: string,
) => Boolean(userId) && conversation.adminIds.includes(userId as string);
