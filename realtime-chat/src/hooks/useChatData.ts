"use client";

import { useEffect } from "react";

import {
  toMessageSnippet,
  toSavedItem,
  toUIConversation,
  toUIMessage,
  toUIUser,
} from "@/lib/chat-mappers";
import {
  getBlockedUsers,
  getBookmarks,
  getConversations,
  getMessages,
  getPinnedMessages,
  getUsers,
} from "@/services/chat.service";
import { chatSocket } from "@/services/socket.service";
import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";
import { useModerationStore } from "@/stores/moderation.store";
import { useSavedStore } from "@/stores/saved.store";

/**
 * Nạp dữ liệu từ REST API vào chat store:
 * 1. Lần đầu vào trang: danh sách người dùng + danh sách cuộc trò chuyện, cùng tin đã lưu và
 *    danh sách người đã chặn (hai thứ này lỗi thì chat vẫn dùng được).
 * 2. Mỗi khi đổi cuộc trò chuyện: lịch sử tin nhắn và tin đã ghim của cuộc đó.
 *
 * Phần realtime (tin nhắn mới, online/offline) nằm ở `useChatSocket`.
 */
export function useChatData() {
  const currentUserId = useAuthStore((state) => state.user?.id);
  const hasHydrated = useAuthStore((state) => state._hasHydrated);
  const activeConversationId = useChatStore(
    (state) => state.activeConversationId,
  );
  const messagesReloadKey = useChatStore((state) => state.messagesReloadKey);

  // 1. Tải danh sách ban đầu.
  useEffect(() => {
    // Đợi Zustand đọc xong localStorage, nếu không sẽ tưởng là chưa đăng nhập.
    if (!hasHydrated || !currentUserId) return;

    const store = useChatStore.getState();

    const loadInitialData = async () => {
      try {
        store.setLoading(true);

        const [users, conversations] = await Promise.all([
          getUsers(),
          getConversations(),
        ]);

        // Bỏ chính mình ra khỏi danh sách người có thể nhắn tin.
        store.setUsers(users.filter((user) => user.id !== currentUserId));

        const uiConversations = conversations.map((conversation) =>
          toUIConversation(conversation, currentUserId),
        );
        store.setConversations(uiConversations);

        // Mở sẵn cuộc trò chuyện gần nhất cho đỡ trống trải.
        if (uiConversations.length > 0) {
          store.setActiveConversationId(uiConversations[0].id);
        }
      } catch (error) {
        console.error("Không tải được dữ liệu chat:", error);
      } finally {
        store.setLoading(false);
      }
    };

    void loadInitialData();
  }, [hasHydrated, currentUserId]);

  // 1b. Tin đã lưu và người đã chặn: phụ, nên tải riêng và không chặn màn hình chat.
  useEffect(() => {
    if (!hasHydrated || !currentUserId) return;

    let cancelled = false;

    const loadExtras = async () => {
      const [bookmarks, blocked] = await Promise.allSettled([
        getBookmarks(),
        getBlockedUsers(),
      ]);
      if (cancelled) return;

      if (bookmarks.status === "fulfilled") {
        useSavedStore.getState().setItems(bookmarks.value.map(toSavedItem));
      } else {
        console.error("Không tải được tin đã lưu:", bookmarks.reason);
      }

      if (blocked.status === "fulfilled") {
        useModerationStore
          .getState()
          .setBlockedUsers(blocked.value.map(toUIUser));
      } else {
        console.error("Không tải được danh sách đã chặn:", blocked.reason);
      }
    };

    void loadExtras();

    return () => {
      cancelled = true;
    };
  }, [hasHydrated, currentUserId]);

  // 2. Tải tin nhắn mỗi khi người dùng mở một cuộc trò chuyện.
  useEffect(() => {
    if (!activeConversationId || !currentUserId) return;

    const store = useChatStore.getState();

    // Vào phòng để nhận sự kiện realtime của riêng cuộc trò chuyện này.
    chatSocket.joinConversation(activeConversationId);

    // Người dùng đổi đoạn chat khi request cũ chưa xong thì bỏ kết quả cũ đi.
    let cancelled = false;

    const loadMessages = async () => {
      store.setMessagesStatus({ loading: true, error: false });

      try {
        // Chỉ tải trang mới nhất; các tin cũ hơn do useOlderMessages tải khi cuộn lên.
        const { messages, hasMore } = await getMessages(activeConversationId);
        if (cancelled) return;

        store.setMessages(messages.map(toUIMessage), hasMore);
        store.setMessagesStatus({ loading: false, error: false });

        // Mở ra là coi như đã đọc.
        store.markConversationRead(activeConversationId);
        chatSocket.markAsRead({ conversationId: activeConversationId });
      } catch (error) {
        if (cancelled) return;

        console.error("Không tải được tin nhắn:", error);
        store.setMessagesStatus({ loading: false, error: true });
      }
    };

    void loadMessages();

    return () => {
      cancelled = true;
    };
  }, [activeConversationId, currentUserId, messagesReloadKey]);

  // 3. Tin đã ghim của đoạn chat đang mở. Tải riêng với lịch sử tin: danh sách ghim có thể gồm tin
  // rất cũ mà trang tin mới nhất không có. Sau đó luôn đồng bộ qua `messageUpdated`.
  useEffect(() => {
    if (!activeConversationId || !currentUserId) return;

    let cancelled = false;

    const loadPinned = async () => {
      try {
        const pinned = await getPinnedMessages(activeConversationId);
        if (cancelled) return;

        useChatStore.getState().setPinnedMessages(pinned.map(toMessageSnippet));
      } catch (error) {
        if (!cancelled) console.error("Không tải được tin đã ghim:", error);
      }
    };

    void loadPinned();

    return () => {
      cancelled = true;
    };
  }, [activeConversationId, currentUserId]);
}
