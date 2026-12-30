import { create } from "zustand";

import {
  formatTime,
  getConversationPreview,
  toMentionedUserIds,
  isThreadReplyForMe,
  toMessageSnippet,
} from "@/lib/chat-mappers";
import type { ApiMessage, ApiUser, ThreadSummary } from "@/types/api";
import type {
  Conversation,
  Message,
  MessageReaction,
  MessageSnippet,
  User,
} from "@/types/chat";

interface ChatState {
  conversations: Conversation[];
  activeConversationId: string;
  messages: Message[];
  users: ApiUser[];
  loading: boolean;
  onlineUsers: Record<string, boolean>;
  searchKeyword: string;
  messagesLoading: boolean;
  messagesError: boolean;
  messagesReloadKey: number;
  hasMoreMessages: boolean;
  loadingOlder: boolean;
  olderError: boolean;
  // Kèm conversationId để khi đổi đoạn chat, dòng "đang gõ" của đoạn cũ tự mất.
  typing: { conversationId: string; userName: string } | null;
  editingMessageId: string | null;
  replyingTo: Message | null;
  pinnedMessages: MessageSnippet[];
  jumpTarget: { conversationId: string; messageId: string } | null;
  highlightedMessageId: string | null;
  // Đoạn vừa "Mark unread" khi đang mở: không tự đánh dấu đã đọc lại lúc quay lại tab.
  unreadHoldId: string | null;
  threadRootId: string | null;
  // Tin gốc đứng đầu, sau đó là các tin trả lời.
  threadMessages: Message[];
  threadLoading: boolean;
  threadError: boolean;
  // Tin trả lời cần cuộn tới khi thread tải xong.
  threadTargetId: string | null;
}

interface ChatActions {
  activeConversation: () => Conversation | undefined;

  setConversations: (conversations: Conversation[]) => void;
  addConversation: (conversation: Conversation) => void;
  upsertConversation: (conversation: Conversation) => void;
  removeConversation: (conversationId: string) => void;
  setActiveConversationId: (conversationId: string) => void;

  setSearchKeyword: (keyword: string) => void;
  setMessagesStatus: (status: { loading: boolean; error: boolean }) => void;
  retryMessages: () => void;

  setMessages: (messages: Message[], hasMore: boolean) => void;
  prependMessages: (
    conversationId: string,
    messages: Message[],
    hasMore: boolean,
  ) => void;
  setOlderStatus: (status: { loading: boolean; error: boolean }) => void;
  setTyping: (typing: ChatState["typing"]) => void;
  setEditingMessageId: (messageId: string | null) => void;
  setReplyingTo: (message: Message | null) => void;
  addMessage: (message: Message) => void;
  openThread: (rootId: string, targetId?: string) => void;
  closeThread: () => void;
  setThreadMessages: (rootId: string, messages: Message[]) => void;
  setThreadStatus: (status: { loading: boolean; error: boolean }) => void;
  clearThreadTarget: () => void;
  addThreadReply: (message: Message) => void;
  setThreadSummary: (rootId: string, thread?: ThreadSummary) => void;
  applyMessageUpdate: (message: ApiMessage) => void;
  setPinnedMessages: (messages: MessageSnippet[]) => void;
  setJumpTarget: (target: ChatState["jumpTarget"]) => void;
  setHighlightedMessageId: (messageId: string | null) => void;
  removeMessage: (messageId: string) => void;
  setMessageReactions: (
    messageId: string,
    reactions: MessageReaction[],
  ) => void;

  setUsers: (users: ApiUser[]) => void;
  setLoading: (loading: boolean) => void;
  setUserOnlineStatus: (userId: string, online: boolean) => void;
  setUserStatus: (
    userId: string,
    statusEmoji: string,
    statusText: string,
  ) => void;

  applyUserUpdate: (
    userId: string,
    name: string,
    avatar: string,
    deleted: boolean,
  ) => void;

  applyIncomingMessage: (
    message: ApiMessage,
    currentUserId: string,
    isLookingAtApp?: boolean,
  ) => void;
  markMessagesRead: (messageIds: string[], readerId: string) => void;
  markMessagesUnread: (
    conversationId: string,
    messageIds: string[],
    userId: string,
    isMe: boolean,
    mentionCount: number,
  ) => void;
  setUnreadHoldId: (conversationId: string | null) => void;
  markConversationRead: (conversationId: string) => void;

  reset: () => void;
}

const CLOSED_THREAD = {
  threadRootId: null,
  threadMessages: [] as Message[],
  threadLoading: false,
  threadError: false,
  threadTargetId: null,
};

const initialState: ChatState = {
  conversations: [],
  activeConversationId: "",
  messages: [],
  users: [],
  loading: true,
  onlineUsers: {},
  searchKeyword: "",
  messagesLoading: false,
  messagesError: false,
  messagesReloadKey: 0,
  hasMoreMessages: false,
  loadingOlder: false,
  olderError: false,
  typing: null,
  editingMessageId: null,
  replyingTo: null,
  pinnedMessages: [],
  jumpTarget: null,
  highlightedMessageId: null,
  unreadHoldId: null,
  ...CLOSED_THREAD,
};

const sortPinned = (pinned: MessageSnippet[]) =>
  [...pinned].sort((a, b) => (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? ""));

const ACTIVE_CHAT_RESET = {
  messages: [] as Message[],
  messagesLoading: true,
  messagesError: false,
  hasMoreMessages: false,
  loadingOlder: false,
  olderError: false,
  editingMessageId: null,
  replyingTo: null,
  pinnedMessages: [] as MessageSnippet[],
  highlightedMessageId: null,
  unreadHoldId: null,
  ...CLOSED_THREAD,
};

// Tin gốc có mặt ở cả khung chính lẫn panel thread nên mọi thay đổi phải áp vào cả hai.
const patchMessages = (
  state: ChatState,
  patch: (message: Message) => Message,
) => ({
  messages: state.messages.map(patch),
  threadMessages: state.threadMessages.map(patch),
});

const patchConversationUser = (
  conversation: Conversation,
  userId: string,
  patch: Partial<User>,
): Conversation => ({
  ...conversation,
  // Chat 1-1 lấy tên người kia làm tên đoạn chat.
  name:
    conversation.user?.id === userId && patch.name
      ? patch.name
      : conversation.name,
  user:
    conversation.user?.id === userId
      ? { ...conversation.user, ...patch }
      : conversation.user,
  members: conversation.members.map((member) =>
    member.id === userId ? { ...member, ...patch } : member,
  ),
});

const withOnline = (
  conversation: Conversation,
  onlineUsers: ChatState["onlineUsers"],
): Conversation => ({
  ...conversation,
  user: conversation.user && {
    ...conversation.user,
    online: onlineUsers[conversation.user.id] ?? false,
  },
  members: conversation.members.map((member) => ({
    ...member,
    online: onlineUsers[member.id] ?? false,
  })),
});

const clearUnread = (conversations: Conversation[], conversationId: string) =>
  conversations.map((conversation) =>
    conversation.id === conversationId
      ? { ...conversation, unreadCount: 0, unreadMentionCount: 0 }
      : conversation,
  );

const patchUser = (
  state: ChatState,
  userId: string,
  patch: Partial<User>,
) => ({
  conversations: state.conversations.map((conversation) =>
    patchConversationUser(conversation, userId, patch),
  ),
  users: state.users.map((user) =>
    user.id === userId ? { ...user, ...patch } : user,
  ),
});

export const useChatStore = create<ChatState & ChatActions>((set, get) => ({
  ...initialState,

  activeConversation: () => {
    const { conversations, activeConversationId } = get();
    return conversations.find(
      (conversation) => conversation.id === activeConversationId,
    );
  },

  setConversations: (conversations) =>
    set((state) => ({
      conversations: conversations.map((conversation) =>
        withOnline(conversation, state.onlineUsers),
      ),
    })),

  addConversation: (conversation) =>
    set((state) => {
      const exists = state.conversations.some(
        (item) => item.id === conversation.id,
      );
      if (exists) return state;

      return {
        conversations: [
          withOnline(conversation, state.onlineUsers),
          ...state.conversations,
        ],
      };
    }),

  upsertConversation: (conversation) =>
    set((state) => {
      const incoming = withOnline(conversation, state.onlineUsers);
      const existing = state.conversations.find(
        (item) => item.id === conversation.id,
      );
      if (!existing) {
        return { conversations: [incoming, ...state.conversations] };
      }

      // Server không gửi unreadCount trong sự kiện cập nhật nên giữ số của mình.
      return {
        conversations: state.conversations.map((item) =>
          item.id === conversation.id
            ? {
                ...incoming,
                unreadCount: existing.unreadCount,
                unreadMentionCount: existing.unreadMentionCount,
              }
            : item,
        ),
      };
    }),

  removeConversation: (conversationId) =>
    set((state) => {
      const conversations = state.conversations.filter(
        (item) => item.id !== conversationId,
      );
      if (conversationId !== state.activeConversationId) {
        return { conversations };
      }

      const next = conversations[0];

      return {
        conversations,
        ...ACTIVE_CHAT_RESET,
        activeConversationId: next?.id ?? "",
        messagesLoading: Boolean(next),
      };
    }),

  setActiveConversationId: (conversationId) =>
    set((state) => ({
      activeConversationId: conversationId,
      // Đổi sang đoạn chat khác thì bỏ tin nhắn cũ ngay, tránh hiện nhầm lịch sử của người trước.
      ...(conversationId !== state.activeConversationId
        ? ACTIVE_CHAT_RESET
        : {}),
      // Bấm lại đoạn đang "Mark unread" thì giữ số chưa đọc, không thì nó mất dù server vẫn tính chưa đọc.
      conversations:
        conversationId === state.activeConversationId &&
        state.unreadHoldId === conversationId
          ? state.conversations
          : clearUnread(state.conversations, conversationId),
    })),

  setSearchKeyword: (keyword) => set({ searchKeyword: keyword }),

  setMessagesStatus: ({ loading, error }) =>
    set({ messagesLoading: loading, messagesError: error }),

  retryMessages: () =>
    set((state) => ({
      messagesLoading: true,
      messagesError: false,
      messagesReloadKey: state.messagesReloadKey + 1,
    })),

  setMessages: (messages, hasMore) =>
    set({ messages, hasMoreMessages: hasMore }),

  prependMessages: (conversationId, messages, hasMore) =>
    set((state) => {
      // Request cũ về muộn sau khi người dùng đã sang đoạn chat khác: bỏ đi.
      if (conversationId !== state.activeConversationId) return state;

      const existing = new Set(state.messages.map((message) => message.id));
      const older = messages.filter((message) => !existing.has(message.id));

      // Tắt "đang tải" trong CÙNG một lần set, nếu tách ra thì chiều cao đổi thêm lần nữa và vị trí cuộn bị lệch.
      return {
        messages: [...older, ...state.messages],
        hasMoreMessages: hasMore,
        loadingOlder: false,
        olderError: false,
      };
    }),

  setOlderStatus: ({ loading, error }) =>
    set({ loadingOlder: loading, olderError: error }),

  setTyping: (typing) => set({ typing }),

  setEditingMessageId: (messageId) => set({ editingMessageId: messageId }),

  setReplyingTo: (message) => set({ replyingTo: message }),

  addMessage: (message) =>
    set((state) => {
      // Người gửi cũng nhận lại newMessage nên phải chống trùng.
      const exists = state.messages.some((item) => item.id === message.id);
      if (exists) return state;

      return { messages: [...state.messages, message] };
    }),

  openThread: (rootId, targetId) =>
    set((state) =>
      rootId === state.threadRootId
        ? { threadTargetId: targetId ?? null }
        : {
            threadRootId: rootId,
            // Hiện ngay tin gốc đã có trong lúc chờ tải.
            threadMessages: state.messages.filter(
              (message) => message.id === rootId,
            ),
            threadLoading: true,
            threadError: false,
            threadTargetId: targetId ?? null,
          },
    ),

  closeThread: () => set(CLOSED_THREAD),

  setThreadMessages: (rootId, messages) =>
    set((state) => {
      if (rootId !== state.threadRootId) return state;

      // Trả lời mới có thể tới qua socket trong lúc đang tải: giữ lại, đừng ghi đè.
      const loaded = new Set(messages.map((message) => message.id));
      const arrived = state.threadMessages.filter(
        (message) => !loaded.has(message.id),
      );

      return {
        threadMessages: [...messages, ...arrived],
        threadLoading: false,
        threadError: false,
      };
    }),

  setThreadStatus: ({ loading, error }) =>
    set({ threadLoading: loading, threadError: error }),

  clearThreadTarget: () => set({ threadTargetId: null }),

  addThreadReply: (message) =>
    set((state) => {
      if (message.threadId !== state.threadRootId) return state;
      if (state.threadMessages.some((item) => item.id === message.id)) {
        return state;
      }

      return { threadMessages: [...state.threadMessages, message] };
    }),

  setThreadSummary: (rootId, thread) =>
    set((state) =>
      patchMessages(state, (message) =>
        message.id === rootId ? { ...message, thread } : message,
      ),
    ),

  applyMessageUpdate: (updated) =>
    set((state) => {
      if (updated.conversationId !== state.activeConversationId) return state;

      const patched = patchMessages(state, (message) =>
        message.id === updated.id
          ? {
              ...message,
              content: updated.content,
              mentionedUserIds: toMentionedUserIds(updated),
              pinnedAt: updated.pinnedAt ?? undefined,
              editedAt: updated.editedAt ?? undefined,
            }
          : message,
      );

      const existing = state.pinnedMessages.find((item) => item.id === updated.id);
      const others = state.pinnedMessages.filter((item) => item.id !== updated.id);

      if (!updated.pinnedAt) return { ...patched, pinnedMessages: others };

      const snippet = toMessageSnippet(updated);
      if (!updated.sender && existing) snippet.senderName = existing.senderName;

      return { ...patched, pinnedMessages: sortPinned([snippet, ...others]) };
    }),

  setPinnedMessages: (messages) =>
    set({ pinnedMessages: sortPinned(messages) }),

  setJumpTarget: (target) => set({ jumpTarget: target }),

  setHighlightedMessageId: (messageId) =>
    set({ highlightedMessageId: messageId }),

  removeMessage: (messageId) =>
    set((state) => ({
      messages: state.messages
        .filter((message) => message.id !== messageId)
        .map((message) =>
          message.replyToId === messageId
            ? { ...message, replyTo: undefined }
            : message,
        ),
      ...(state.threadRootId === messageId
        ? CLOSED_THREAD
        : {
            threadMessages: state.threadMessages.filter(
              (message) => message.id !== messageId,
            ),
          }),
      replyingTo: state.replyingTo?.id === messageId ? null : state.replyingTo,
      pinnedMessages: state.pinnedMessages.filter(
        (message) =>
          message.id !== messageId && message.threadId !== messageId,
      ),
      editingMessageId:
        state.editingMessageId === messageId ? null : state.editingMessageId,
    })),

  setMessageReactions: (messageId, reactions) =>
    set((state) =>
      patchMessages(state, (message) =>
        message.id === messageId ? { ...message, reactions } : message,
      ),
    ),

  setUsers: (users) =>
    set((state) => ({
      users: users.map((user) => ({
        ...user,
        online: state.onlineUsers[user.id] ?? false,
      })),
    })),

  setLoading: (loading) => set({ loading }),

  setUserOnlineStatus: (userId, online) =>
    set((state) => ({
      onlineUsers: { ...state.onlineUsers, [userId]: online },
      ...patchUser(state, userId, { online }),
    })),

  setUserStatus: (userId, statusEmoji, statusText) =>
    set((state) => patchUser(state, userId, { statusEmoji, statusText })),

  applyUserUpdate: (userId, name, avatar, deleted) =>
    set((state) => {
      if (!deleted) return patchUser(state, userId, { name, avatar });

      const patched = patchUser(state, userId, {
        name,
        avatar,
        deleted,
        statusEmoji: "",
        statusText: "",
      });
      return {
        ...patched,
        users: patched.users.filter((user) => user.id !== userId),
      };
    }),

  applyIncomingMessage: (message, currentUserId, isLookingAtApp = true) =>
    set((state) => {
      const target = state.conversations.find(
        (conversation) => conversation.id === message.conversationId,
      );
      if (!target) return state;

      // Chưa đọc nếu tin của người khác và mình chưa nhìn thấy: đoạn chat khác, hoặc tab ẩn / mất focus.
      const isUnread =
        message.senderId !== currentUserId &&
        (message.conversationId !== state.activeConversationId ||
          !isLookingAtApp) &&
        (!message.threadId ||
          isThreadReplyForMe(message, target.type, currentUserId));

      const mentionsMe = toMentionedUserIds(message).includes(currentUserId);

      const counted: Conversation = {
        ...target,
        unreadCount: target.unreadCount + (isUnread ? 1 : 0),
        unreadMentionCount:
          target.unreadMentionCount + (isUnread && mentionsMe ? 1 : 0),
      };

      // Trả lời trong thread không hiện ở khung chính nên không đổi tin cuối và thứ tự ở sidebar.
      if (message.threadId) {
        return {
          conversations: state.conversations.map((conversation) =>
            conversation.id === counted.id ? counted : conversation,
          ),
        };
      }

      const updated: Conversation = {
        ...counted,
        lastMessage: getConversationPreview(message),
        timestamp: formatTime(message.createdAt),
      };

      return {
        conversations: [
          updated,
          ...state.conversations.filter(
            (conversation) => conversation.id !== message.conversationId,
          ),
        ],
      };
    }),

  markMessagesRead: (messageIds, readerId) =>
    set((state) =>
      patchMessages(state, (message) => {
        const alreadyRead = message.readBy.includes(readerId);
        if (!messageIds.includes(message.id) || alreadyRead) return message;

        const readBy = [...message.readBy, readerId];

        return { ...message, readBy, read: readBy.length > 1 };
      }),
    ),

  markMessagesUnread: (
    conversationId,
    messageIds,
    userId,
    isMe,
    mentionCount,
  ) =>
    set((state) => ({
      ...patchMessages(state, (message) => {
        if (!messageIds.includes(message.id)) return message;

        const readBy = message.readBy.filter((id) => id !== userId);

        return { ...message, readBy, read: readBy.length > 1 };
      }),
      conversations: isMe
        ? state.conversations.map((conversation) =>
            conversation.id === conversationId
              ? {
                  ...conversation,
                  unreadCount: conversation.unreadCount + messageIds.length,
                  unreadMentionCount:
                    conversation.unreadMentionCount + mentionCount,
                }
              : conversation,
          )
        : state.conversations,
      unreadHoldId:
        isMe && conversationId === state.activeConversationId
          ? conversationId
          : state.unreadHoldId,
    })),

  setUnreadHoldId: (conversationId) => set({ unreadHoldId: conversationId }),

  markConversationRead: (conversationId) =>
    set((state) => ({
      conversations: clearUnread(state.conversations, conversationId),
    })),

  reset: () => set(initialState),
}));

export const selectTypingUser = (state: ChatState): string | undefined =>
  state.typing?.conversationId === state.activeConversationId
    ? state.typing.userName
    : undefined;
