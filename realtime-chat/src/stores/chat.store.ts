import { create } from "zustand";

import { formatTime, getConversationPreview } from "@/lib/chat-mappers";
import type { ApiMessage, ApiUser } from "@/types/api";
import type { Conversation, Message } from "@/types/chat";

/**
 * Kho dữ liệu chung của màn hình chat (Zustand).
 *
 * Store chỉ giữ state và các hàm sửa state. Việc gọi API nằm ở `services/`,
 * việc lắng nghe socket nằm ở `hooks/useChatSocket.ts`.
 */

interface ChatState {
  conversations: Conversation[];
  activeConversationId: string;
  messages: Message[];
  /** Danh sách người có thể bắt đầu chat (đã bỏ chính mình). */
  users: ApiUser[];
  loading: boolean;
  /** userId -> đang online hay không. Nhớ riêng để gắn lại mỗi khi nạp dữ liệu mới. */
  onlineUsers: Record<string, boolean>;
  /** Từ khoá ở ô tìm kiếm trên thanh trên cùng, dùng để lọc danh sách chat. */
  searchKeyword: string;
  /** Đang tải lịch sử tin nhắn của cuộc trò chuyện vừa mở. */
  messagesLoading: boolean;
  /** Tải lịch sử tin nhắn thất bại, giao diện hiện nút "Try again". */
  messagesError: boolean;
  /** Tăng lên mỗi lần bấm "Try again" để hook tải lại tin nhắn. */
  messagesReloadKey: number;
  /** Phía trước tin cũ nhất đang hiện còn tin cũ hơn trên server hay không. */
  hasMoreMessages: boolean;
  /** Đang tải thêm tin cũ (khi cuộn lên đầu). */
  loadingOlder: boolean;
  /** Tải thêm tin cũ thất bại, giao diện hiện nút thử lại. */
  olderError: boolean;
}

interface ChatActions {
  activeConversation: () => Conversation | undefined;

  setConversations: (conversations: Conversation[]) => void;
  addConversation: (conversation: Conversation) => void;
  setActiveConversationId: (conversationId: string) => void;

  setSearchKeyword: (keyword: string) => void;
  setMessagesStatus: (status: { loading: boolean; error: boolean }) => void;
  retryMessages: () => void;

  setMessages: (messages: Message[], hasMore: boolean) => void;
  /** Ghép một trang tin cũ vào ĐẦU danh sách. Bỏ qua nếu người dùng đã đổi sang đoạn chat khác. */
  prependMessages: (
    conversationId: string,
    messages: Message[],
    hasMore: boolean,
  ) => void;
  setOlderStatus: (status: { loading: boolean; error: boolean }) => void;
  addMessage: (message: Message) => void;
  updateMessageContent: (messageId: string, content: string) => void;
  removeMessage: (messageId: string) => void;

  setUsers: (users: ApiUser[]) => void;
  setLoading: (loading: boolean) => void;
  setUserOnlineStatus: (userId: string, online: boolean) => void;
  /** Một người đổi trạng thái cá nhân: cập nhật ở danh sách chat và danh bạ. */
  setUserStatus: (
    userId: string,
    statusEmoji: string,
    statusText: string,
  ) => void;

  /** Cập nhật dòng xem trước + đẩy cuộc trò chuyện lên đầu danh sách. */
  applyIncomingMessage: (message: ApiMessage, currentUserId: string) => void;
  markMessagesRead: (messageIds: string[], readerId: string) => void;
  markConversationRead: (conversationId: string) => void;

  /** Xoá sạch state, gọi khi đăng xuất để người sau không thấy chat của người trước. */
  reset: () => void;
}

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
};

/** Gắn lại trạng thái online đã nhớ vào người kia của một cuộc trò chuyện. */
const withOnline = (
  conversation: Conversation,
  onlineUsers: ChatState["onlineUsers"],
): Conversation => ({
  ...conversation,
  user: {
    ...conversation.user,
    online: onlineUsers[conversation.user.id] ?? false,
  },
});

/** Xoá số tin chưa đọc của một cuộc trò chuyện. */
const clearUnread = (conversations: Conversation[], conversationId: string) =>
  conversations.map((conversation) =>
    conversation.id === conversationId
      ? { ...conversation, unreadCount: 0 }
      : conversation,
  );

/**
 * Sửa thông tin của một người ở cả hai nơi họ xuất hiện:
 * danh sách chat (`conversations`) và danh bạ (`users`).
 */
const patchUser = (
  state: ChatState,
  userId: string,
  patch: { online?: boolean; statusEmoji?: string; statusText?: string },
) => ({
  conversations: state.conversations.map((conversation) =>
    conversation.user.id === userId
      ? { ...conversation, user: { ...conversation.user, ...patch } }
      : conversation,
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

  setActiveConversationId: (conversationId) =>
    set((state) => ({
      activeConversationId: conversationId,
      // Đổi sang đoạn chat khác thì bỏ tin nhắn cũ ngay, tránh hiện nhầm lịch sử của người trước.
      ...(conversationId !== state.activeConversationId
        ? {
            messages: [],
            messagesLoading: true,
            messagesError: false,
            hasMoreMessages: false,
            loadingOlder: false,
            olderError: false,
          }
        : {}),
      // Mở cuộc trò chuyện nào thì xoá luôn số tin chưa đọc của nó.
      conversations: clearUnread(state.conversations, conversationId),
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

      // Phòng khi một tin vừa đến qua socket đã nằm sẵn trong danh sách.
      const existing = new Set(state.messages.map((message) => message.id));
      const older = messages.filter((message) => !existing.has(message.id));

      // Tắt luôn trạng thái "đang tải" trong CÙNG một lần set: nếu tách ra, chiều cao danh sách
      // đổi thêm một lần nữa và vị trí cuộn vừa giữ xong sẽ bị lệch.
      return {
        messages: [...older, ...state.messages],
        hasMoreMessages: hasMore,
        loadingOlder: false,
        olderError: false,
      };
    }),

  setOlderStatus: ({ loading, error }) =>
    set({ loadingOlder: loading, olderError: error }),

  addMessage: (message) =>
    set((state) => {
      // Người gửi cũng nhận lại sự kiện newMessage nên phải chống trùng.
      const exists = state.messages.some((item) => item.id === message.id);
      if (exists) return state;

      return { messages: [...state.messages, message] };
    }),

  updateMessageContent: (messageId, content) =>
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === messageId ? { ...message, content } : message,
      ),
    })),

  removeMessage: (messageId) =>
    set((state) => ({
      messages: state.messages.filter((message) => message.id !== messageId),
    })),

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

  applyIncomingMessage: (message, currentUserId) =>
    set((state) => {
      const target = state.conversations.find(
        (conversation) => conversation.id === message.conversationId,
      );
      if (!target) return state;

      // Chỉ cộng tin chưa đọc khi tin của người khác VÀ mình đang không mở đoạn chat đó.
      const isUnread =
        message.senderId !== currentUserId &&
        message.conversationId !== state.activeConversationId;

      const updated: Conversation = {
        ...target,
        lastMessage: getConversationPreview(message),
        timestamp: formatTime(message.createdAt),
        unreadCount: target.unreadCount + (isUnread ? 1 : 0),
      };

      // Đưa lên đầu danh sách giống các app chat khác.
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
    set((state) => ({
      messages: state.messages.map((message) => {
        const alreadyRead = message.readBy.includes(readerId);
        if (!messageIds.includes(message.id) || alreadyRead) return message;

        const readBy = [...message.readBy, readerId];

        return { ...message, readBy, read: readBy.length > 1 };
      }),
    })),

  markConversationRead: (conversationId) =>
    set((state) => ({
      conversations: clearUnread(state.conversations, conversationId),
    })),

  reset: () => set(initialState),
}));
