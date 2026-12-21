import { toUIConversation } from "@/lib/chat-mappers";
import {
  addChannelMembersRequest,
  createChannelRequest,
  deleteConversationRequest,
  joinChannelRequest,
  leaveChannelRequest,
  removeChannelMemberRequest,
  setChannelAdminRequest,
  updateChannelRequest,
} from "@/services/chat.service";
import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";
import { useUiStore } from "@/stores/ui.store";
import type { ApiConversation } from "@/types/api";

const saveToStore = (conversation: ApiConversation) => {
  const currentUserId = useAuthStore.getState().user?.id ?? "";
  const uiConversation = toUIConversation(conversation, currentUserId);
  useChatStore.getState().upsertConversation(uiConversation);

  return uiConversation;
};

const openChannel = (conversation: ApiConversation) => {
  const { id } = saveToStore(conversation);
  useChatStore.getState().setActiveConversationId(id);
  useUiStore.getState().setMobileListOpen(false);
};

// Các hàm ném lỗi lên để hộp thoại tự hiện thông báo.
export const createChannel = async (payload: {
  name: string;
  description?: string;
  isPrivate?: boolean;
}) => openChannel(await createChannelRequest(payload));

export const joinChannel = async (conversationId: string) =>
  openChannel(await joinChannelRequest(conversationId));

export const leaveChannel = async (conversationId: string) => {
  await leaveChannelRequest(conversationId);
  useChatStore.getState().removeConversation(conversationId);
};

export const deleteChannel = async (conversationId: string) => {
  await deleteConversationRequest(conversationId);
  useChatStore.getState().removeConversation(conversationId);
};

export const updateChannel = async (
  conversationId: string,
  payload: { name?: string; description?: string },
) => {
  saveToStore(await updateChannelRequest(conversationId, payload));
};

export const addChannelMembers = async (
  conversationId: string,
  userIds: string[],
) => {
  saveToStore(await addChannelMembersRequest(conversationId, userIds));
};

export const removeChannelMember = async (
  conversationId: string,
  userId: string,
) => {
  saveToStore(await removeChannelMemberRequest(conversationId, userId));
};

export const setChannelAdmin = async (
  conversationId: string,
  userId: string,
  isAdmin: boolean,
) => {
  saveToStore(await setChannelAdminRequest(conversationId, userId, isAdmin));
};
