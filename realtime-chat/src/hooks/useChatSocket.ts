"use client";

import { useEffect } from "react";

import {
  getConversationPreview,
  groupReactions,
  toUIConversation,
  toUIMessage,
} from "@/lib/chat-mappers";
import { refreshAccessToken } from "@/lib/axios";
import {
  isUserLookingAtApp,
  playMessageSound,
  showMessageNotification,
} from "@/lib/notifications";
import { getConversation } from "@/services/chat.service";
import { chatSocket } from "@/services/socket.service";
import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";
import { useNotificationStore } from "@/stores/notification.store";
import { useSavedStore } from "@/stores/saved.store";
import type { ApiMessage } from "@/types/api";

/**
 * Mở kết nối WebSocket và đồng bộ mọi sự kiện realtime vào chat store.
 *
 * Chỉ được dùng ở MỘT nơi duy nhất (app/page.tsx); nếu gọi ở nhiều component
 * thì mỗi component sẽ đăng ký thêm một bộ listener trùng nhau.
 *
 * Không trả về gì: mọi thứ (kể cả "ai đang gõ") đều đổ vào store, component nào cần thì tự đọc.
 */
export function useChatSocket() {
  const currentUserId = useAuthStore((state) => state.user?.id);
  // Chỉ cần biết CÓ token hay không, không phụ thuộc giá trị: access token được làm mới ngầm mỗi
  // 15 phút, nếu effect phụ thuộc vào giá trị thì mỗi lần làm mới sẽ đóng rồi mở lại socket.
  // Socket tự đọc token mới nhất mỗi lần bắt tay (xem `chatSocket.connect`).
  const hasToken = useAuthStore((state) => Boolean(state.accessToken));
  const clearAuth = useAuthStore((state) => state.clearAuth);

  useEffect(() => {
    // Không có token thì khỏi mở socket: server sẽ từ chối ngay ở handshake.
    if (!currentUserId || !hasToken) return;

    // Các hàm dưới đây lấy state mới nhất bằng getState() thay vì đọc biến
    // trong closure, vì listener chỉ được đăng ký một lần.
    const store = () => useChatStore.getState();

    /**
     * Nhận tin nhắn từ một cuộc trò chuyện chưa có trong danh sách
     * (người lạ vừa nhắn lần đầu) -> tải thông tin cuộc trò chuyện đó về.
     */
    const ensureConversationLoaded = async (conversationId: string) => {
      const exists = store().conversations.some(
        (conversation) => conversation.id === conversationId,
      );
      if (exists) return;

      try {
        const conversation = await getConversation(conversationId);
        store().addConversation(toUIConversation(conversation, currentUserId));
      } catch (error) {
        console.error("Không tải được cuộc trò chuyện:", error);
      }
    };

    /** Báo cho người dùng biết có tin mới: thông báo hệ điều hành và/hoặc tiếng ping, theo tuỳ chọn của họ. */
    const alertNewMessage = (message: ApiMessage) => {
      const { desktopEnabled, soundEnabled, mutedConversations } =
        useNotificationStore.getState();

      // Đoạn chat đã tắt thông báo: im lặng hoàn toàn (số chưa đọc vẫn được cộng ở store).
      if (mutedConversations[message.conversationId]) return;

      if (soundEnabled) playMessageSound();

      if (desktopEnabled) {
        const conversation = store().conversations.find(
          (item) => item.id === message.conversationId,
        );

        showMessageNotification({
          title: conversation?.user.name ?? message.sender?.name ?? "New message",
          body: getConversationPreview(message),
          conversationId: message.conversationId,
          // Bấm vào thông báo thì mở đúng đoạn chat đó.
          onClick: () => store().setActiveConversationId(message.conversationId),
        });
      }
    };

    const handleNewMessage = async (message: ApiMessage) => {
      await ensureConversationLoaded(message.conversationId);

      const activeId = store().activeConversationId;
      const isActive = message.conversationId === activeId;
      const isFromOther = message.senderId !== currentUserId;

      // "Đang mở đoạn chat" chưa đủ để coi là đã đọc: tab bị ẩn hay cửa sổ khác đang được focus
      // thì người dùng không hề thấy tin. Phải kiểm tra cả hai thì dấu "Seen" bên người gửi mới thật.
      const isLooking = isUserLookingAtApp();

      if (isActive) {
        store().addMessage(toUIMessage(message));

        if (isFromOther && isLooking) {
          // Có tin mới đến lúc đang xem thì coi là đã xem hết, kể cả các tin vừa "Mark unread".
          store().setUnreadHoldId(null);
          store().markConversationRead(activeId);
          chatSocket.markAsRead({ conversationId: activeId });
        }
      }

      store().applyIncomingMessage(message, currentUserId, isLooking);

      // Chỉ làm phiền khi người dùng chưa nhìn thấy tin này.
      if (isFromOther && !(isActive && isLooking)) {
        alertNewMessage(message);
      }
    };

    /**
     * Người dùng quay lại tab / focus lại cửa sổ: các tin đến lúc họ vắng mặt ở đoạn chat đang mở
     * giờ mới được xem, nên đánh dấu đã đọc ở đây.
     */
    const markActiveConversationReadIfViewing = () => {
      if (!isUserLookingAtApp()) return;

      const active = store().activeConversation();
      if (!active || active.unreadCount === 0) return;

      // Vừa "Mark unread" ở đoạn chat này: đừng đánh dấu lại ngay, người dùng muốn nó còn chưa đọc.
      // Quay lại từ đoạn chat khác thì đã gỡ khoá này (xem chat.store.setActiveConversationId).
      if (store().unreadHoldId === active.id) return;

      store().markConversationRead(active.id);
      chatSocket.markAsRead({ conversationId: active.id });
    };

    document.addEventListener("visibilitychange", markActiveConversationReadIfViewing);
    window.addEventListener("focus", markActiveConversationReadIfViewing);

    // Truyền HÀM lấy token, không truyền chuỗi: socket tự nối lại sau khi rớt mạng và lúc đó phải
    // gửi token mới nhất, không phải token đã hết hạn từ lúc mở trang.
    chatSocket.connect(() => useAuthStore.getState().accessToken);

    // Server từ chối bắt tay (token hết hạn) thì thử làm mới token MỘT lần rồi nối lại. Nối lại mà
    // vẫn bị từ chối thì thôi, đăng nhập lại: không có vòng lặp. Kết nối được thì cho phép thử lại lần sau.
    let triedRefresh = false;

    // Mỗi hàm on() trả về hàm huỷ đăng ký, gom lại để cleanup một lượt.
    const unsubscribes = [
      chatSocket.on("presence:update", ({ userId, online }) => {
        store().setUserOnlineStatus(userId, online);
      }),

      // Server tự gửi danh sách này mỗi lần socket kết nối (kể cả khi nối lại).
      chatSocket.on("presence:list", ({ onlineUserIds }) => {
        onlineUserIds.forEach((userId) =>
          store().setUserOnlineStatus(userId, true),
        );
      }),

      chatSocket.on("newMessage", (message) => {
        void handleNewMessage(message);
      }),

      // Sửa nội dung, ghim, bỏ ghim đều đi qua sự kiện này.
      chatSocket.on("messageUpdated", (message) => {
        store().applyMessageUpdate(message);
        // Tin đã lưu mà bị sửa thì dòng xem trước trong "Saved items" cũng đổi theo.
        useSavedStore.getState().patchContent(message.id, message.content);
      }),

      chatSocket.on("messageDeleted", ({ messageId }) => {
        store().removeMessage(messageId);
        useSavedStore.getState().removeItem(messageId);
      }),

      chatSocket.on("reactionUpdated", ({ conversationId, messageId, reactions }) => {
        // Store chỉ giữ tin nhắn của đoạn chat đang mở; đoạn khác sẽ tải lại reaction khi mở.
        if (conversationId !== store().activeConversationId) return;
        store().setMessageReactions(messageId, groupReactions(reactions));
      }),

      chatSocket.on("userTyping", ({ conversationId, userId, isTyping }) => {
        const isOtherPersonInThisChat =
          conversationId === store().activeConversationId &&
          userId !== currentUserId;
        if (!isOtherPersonInThisChat) return;

        store().setTyping(
          isTyping
            ? {
                conversationId,
                userName: store().activeConversation()?.user.name ?? "User",
              }
            : null,
        );
      }),

      chatSocket.on("messagesRead", ({ conversationId, userId, messageIds }) => {
        if (conversationId !== store().activeConversationId) return;

        store().markMessagesRead(messageIds, userId);
        if (userId === currentUserId) {
          store().markConversationRead(conversationId);
        }
      }),

      // Ai đó (mình ở tab khác, hoặc người kia) đánh dấu chưa đọc.
      chatSocket.on("messagesUnread", ({ conversationId, userId, messageIds }) => {
        store().markMessagesUnread(
          conversationId,
          messageIds,
          userId,
          userId === currentUserId,
        );
      }),

      chatSocket.on("userStatusUpdate", ({ userId, statusEmoji, statusText }) => {
        store().setUserStatus(userId, statusEmoji, statusText);

        // Mình đổi trạng thái ở tab khác thì tab này cũng cập nhật theo.
        if (userId === currentUserId) {
          useAuthStore.getState().updateStatus(statusEmoji, statusText);
        }
      }),

      chatSocket.onConnect(() => {
        triedRefresh = false;
      }),

      // Server từ chối token ngay ở handshake. Rớt mạng thì willRetry = true, socket.io tự nối lại
      // nên bỏ qua. Còn lại thường là access token hết hạn: làm mới rồi nối lại; không làm mới
      // được (hoặc nối lại vẫn bị từ chối) thì phải đăng nhập lại.
      chatSocket.onConnectError((error, willRetry) => {
        if (willRetry) return;

        console.error("WebSocket bị từ chối:", error.message);

        if (triedRefresh) {
          clearAuth();
          return;
        }
        triedRefresh = true;

        void refreshAccessToken().then((token) => {
          if (token) {
            chatSocket.reconnect();
          } else {
            clearAuth();
          }
        });
      }),
    ];

    return () => {
      unsubscribes.forEach((unsubscribe) => unsubscribe());
      document.removeEventListener(
        "visibilitychange",
        markActiveConversationReadIfViewing,
      );
      window.removeEventListener("focus", markActiveConversationReadIfViewing);
      chatSocket.disconnect();
    };
  }, [currentUserId, hasToken, clearAuth]);
}
