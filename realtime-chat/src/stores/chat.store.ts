import { create } from "zustand";

import {
  formatTime,
  getConversationPreview,
  toMessageSnippet,
} from "@/lib/chat-mappers";
import type { ApiMessage, ApiUser } from "@/types/api";
import type {
  Conversation,
  Message,
  MessageReaction,
  MessageSnippet,
} from "@/types/chat";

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
  /**
   * Người kia đang gõ. Nhớ kèm conversationId để khi đổi sang đoạn chat khác,
   * dòng "đang gõ" của đoạn cũ tự mất (xem selector `selectTypingUser`).
   */
  typing: { conversationId: string; userName: string } | null;
  /** Tin nhắn đang được sửa tại chỗ. Mỗi lúc chỉ sửa một tin, giống Slack. */
  editingMessageId: string | null;
  /**
   * Bản nháp đang gõ dở của từng đoạn chat: conversationId -> chữ.
   * Chuyển sang chat khác rồi quay lại vẫn còn. Chỉ nằm trong RAM: tải lại trang là mất.
   */
  drafts: Record<string, string>;
  /** Tin đã ghim của đoạn chat đang mở, ghim mới nhất lên đầu. Đổi đoạn chat thì xoá để tải lại. */
  pinnedMessages: MessageSnippet[];
  /**
   * Tin cần cuộn tới (bấm từ kết quả tìm kiếm, tin đã ghim, tin đã lưu). `useJumpToMessage` đọc
   * cái này, mở đoạn chat, tải tin cũ nếu cần rồi xoá đi.
   */
  jumpTarget: { conversationId: string; messageId: string } | null;
  /** Tin đang được làm nổi bật vài giây sau khi cuộn tới. */
  highlightedMessageId: string | null;
  /**
   * Đoạn chat vừa bị người dùng "Mark unread" khi đang mở. Trong lúc này đừng tự đánh dấu đã đọc
   * lại (lúc quay lại tab/cửa sổ), nếu không thao tác vừa làm bị huỷ ngay. Hết tác dụng khi đổi
   * đoạn chat hoặc có tin mới đến.
   */
  unreadHoldId: string | null;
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
  setTyping: (typing: ChatState["typing"]) => void;
  /** Mở ô sửa cho một tin; truyền `null` để đóng. */
  setEditingMessageId: (messageId: string | null) => void;
  /** Ghi bản nháp cho một đoạn chat; chuỗi rỗng thì xoá bản nháp. */
  setDraft: (conversationId: string, text: string) => void;
  addMessage: (message: Message) => void;
  /** Server báo một tin vừa đổi (sửa nội dung, ghim / bỏ ghim): cập nhật tin và danh sách ghim. */
  applyMessageUpdate: (message: ApiMessage) => void;
  setPinnedMessages: (messages: MessageSnippet[]) => void;
  setJumpTarget: (target: ChatState["jumpTarget"]) => void;
  setHighlightedMessageId: (messageId: string | null) => void;
  removeMessage: (messageId: string) => void;
  /** Thay toàn bộ reaction của một tin nhắn bằng danh sách server vừa gửi. */
  setMessageReactions: (
    messageId: string,
    reactions: MessageReaction[],
  ) => void;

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
  applyIncomingMessage: (
    message: ApiMessage,
    currentUserId: string,
    isLookingAtApp?: boolean,
  ) => void;
  markMessagesRead: (messageIds: string[], readerId: string) => void;
  /**
   * `userId` vừa đánh dấu chưa đọc các tin này: bỏ họ khỏi `readBy` (dấu Seen của người gửi quay lại
   * Sent). Nếu là mình thì cộng thêm vào số tin chưa đọc của đoạn chat và giữ nó chưa đọc.
   */
  markMessagesUnread: (
    conversationId: string,
    messageIds: string[],
    userId: string,
    isMe: boolean,
  ) => void;
  setUnreadHoldId: (conversationId: string | null) => void;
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
  typing: null,
  editingMessageId: null,
  drafts: {},
  pinnedMessages: [],
  jumpTarget: null,
  highlightedMessageId: null,
  unreadHoldId: null,
};

/** Ghim mới nhất lên đầu. */
const sortPinned = (pinned: MessageSnippet[]) =>
  [...pinned].sort((a, b) => (b.pinnedAt ?? "").localeCompare(a.pinnedAt ?? ""));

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
            editingMessageId: null,
            pinnedMessages: [],
            highlightedMessageId: null,
            unreadHoldId: null,
          }
        : {}),
      // Mở cuộc trò chuyện nào thì xoá luôn số tin chưa đọc của nó. Trừ khi bấm lại đúng đoạn chat
      // đang mở mà mình vừa "Mark unread": không thì số chưa đọc biến mất dù server vẫn tính là chưa đọc.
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

  setTyping: (typing) => set({ typing }),

  setEditingMessageId: (messageId) => set({ editingMessageId: messageId }),

  setDraft: (conversationId, text) =>
    set((state) => {
      // Sao chép ra object mới (zustand chỉ vẽ lại khi tham chiếu đổi), rồi sửa bản sao.
      const drafts = { ...state.drafts };
      if (text) {
        drafts[conversationId] = text;
      } else {
        // Xoá hẳn khoá khi rỗng để sidebar biết đoạn chat này không còn bản nháp.
        delete drafts[conversationId];
      }
      return { drafts };
    }),

  addMessage: (message) =>
    set((state) => {
      // Người gửi cũng nhận lại sự kiện newMessage nên phải chống trùng.
      const exists = state.messages.some((item) => item.id === message.id);
      if (exists) return state;

      return { messages: [...state.messages, message] };
    }),

  applyMessageUpdate: (updated) =>
    set((state) => {
      // Store chỉ giữ tin và danh sách ghim của đoạn chat đang mở.
      if (updated.conversationId !== state.activeConversationId) return state;

      const messages = state.messages.map((message) =>
        message.id === updated.id
          ? {
              ...message,
              content: updated.content,
              pinnedAt: updated.pinnedAt ?? undefined,
            }
          : message,
      );

      const existing = state.pinnedMessages.find((item) => item.id === updated.id);
      const others = state.pinnedMessages.filter((item) => item.id !== updated.id);

      if (!updated.pinnedAt) return { messages, pinnedMessages: others };

      const snippet = toMessageSnippet(updated);
      // Tin gửi kèm thiếu thông tin người gửi thì giữ tên đã có.
      if (!updated.sender && existing) snippet.senderName = existing.senderName;

      return { messages, pinnedMessages: sortPinned([snippet, ...others]) };
    }),

  setPinnedMessages: (messages) =>
    set({ pinnedMessages: sortPinned(messages) }),

  setJumpTarget: (target) => set({ jumpTarget: target }),

  setHighlightedMessageId: (messageId) =>
    set({ highlightedMessageId: messageId }),

  removeMessage: (messageId) =>
    set((state) => ({
      messages: state.messages.filter((message) => message.id !== messageId),
      pinnedMessages: state.pinnedMessages.filter(
        (message) => message.id !== messageId,
      ),
      // Tin đang sửa dở bị xoá (ví dụ xoá ở tab khác) thì đóng luôn ô sửa.
      editingMessageId:
        state.editingMessageId === messageId ? null : state.editingMessageId,
    })),

  setMessageReactions: (messageId, reactions) =>
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === messageId ? { ...message, reactions } : message,
      ),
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

  applyIncomingMessage: (message, currentUserId, isLookingAtApp = true) =>
    set((state) => {
      const target = state.conversations.find(
        (conversation) => conversation.id === message.conversationId,
      );
      if (!target) return state;

      // Cộng tin chưa đọc khi tin của người khác VÀ mình chưa nhìn thấy nó: hoặc đang mở đoạn chat
      // khác, hoặc đang mở đúng đoạn chat đó nhưng tab bị ẩn / cửa sổ không được focus.
      const isUnread =
        message.senderId !== currentUserId &&
        (message.conversationId !== state.activeConversationId ||
          !isLookingAtApp);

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

  markMessagesUnread: (conversationId, messageIds, userId, isMe) =>
    set((state) => ({
      messages: state.messages.map((message) => {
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

/** Bản nháp của đoạn chat đang mở ("" nếu chưa gõ gì). */
export const selectActiveDraft = (state: ChatState): string =>
  state.drafts[state.activeConversationId] ?? "";

/** Tên người đang gõ trong đoạn chat đang mở, hoặc undefined nếu không ai gõ. */
export const selectTypingUser = (state: ChatState): string | undefined =>
  state.typing?.conversationId === state.activeConversationId
    ? state.typing.userName
    : undefined;
