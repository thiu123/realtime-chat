"use client";

import { useEffect } from "react";

import {
  getConversationPreview,
  groupReactions,
  isThreadReplyForMe,
  toMentionedUserIds,
  toUIConversation,
  toUIMessage,
} from "@/lib/chat-mappers";
import {
  abandonCall,
  handleCallAccepted,
  handleCallAnsweredElsewhere,
  handleCallEnded,
  handleCallSignal,
  handleIncomingCall,
} from "@/hooks/useCallActions";
import { openThread } from "@/hooks/useThread";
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

// Chỉ dùng ở MỘT nơi (app/page.tsx), nếu không mỗi component sẽ đăng ký thêm một bộ listener trùng nhau.
export function useChatSocket() {
  const currentUserId = useAuthStore((state) => state.user?.id);
  // Chỉ phụ thuộc việc CÓ token hay không: access token làm mới ngầm mỗi 15 phút, phụ thuộc giá trị thì mỗi lần sẽ đóng rồi mở lại socket.
  const hasToken = useAuthStore((state) => Boolean(state.accessToken));
  const clearAuth = useAuthStore((state) => state.clearAuth);

  useEffect(() => {
    if (!currentUserId || !hasToken) return;

    // Lấy state bằng getState() vì listener chỉ đăng ký một lần (closure sẽ cũ).
    const store = () => useChatStore.getState();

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

    const alertNewMessage = (message: ApiMessage) => {
      const { desktopEnabled, soundEnabled, mutedConversations } =
        useNotificationStore.getState();

      const mentionsMe = toMentionedUserIds(message).includes(currentUserId);
      if (mutedConversations[message.conversationId] && !mentionsMe) return;

      if (soundEnabled) playMessageSound();

      if (desktopEnabled) {
        const conversation = store().conversations.find(
          (item) => item.id === message.conversationId,
        );

        const isChannel = conversation?.type === "channel";
        const preview = getConversationPreview(message);

        const channelTitle = mentionsMe
          ? `${message.sender?.name ?? "Someone"} mentioned you in #${conversation?.name}`
          : message.threadId
            ? `New reply in #${conversation?.name}`
            : `#${conversation?.name}`;

        showMessageNotification({
          title: isChannel
            ? channelTitle
            : (conversation?.name ?? message.sender?.name ?? "New message"),
          body:
            isChannel && message.sender
              ? `${message.sender.name}: ${preview}`
              : preview,
          conversationId: message.conversationId,
          onClick: () => {
            store().setActiveConversationId(message.conversationId);
            if (message.threadId) openThread(message.threadId);
          },
        });
      }
    };

    const handleNewMessage = async (message: ApiMessage) => {
      await ensureConversationLoaded(message.conversationId);

      const activeId = store().activeConversationId;
      const isActive = message.conversationId === activeId;
      const isFromOther = message.senderId !== currentUserId;

      // Đang mở đoạn chat chưa đủ để coi là đã đọc: tab ẩn / cửa sổ không focus thì người dùng không thấy tin.
      const isLooking = isUserLookingAtApp();

      if (isActive) {
        if (message.threadId) {
          store().addThreadReply(toUIMessage(message));
          store().setThreadSummary(message.threadId, message.thread ?? undefined);
        } else {
          store().addMessage(toUIMessage(message));
        }

        // Trả lời trong thread không được xoá dấu "Mark unread" của khung chính.
        const keepsUnreadHold =
          Boolean(message.threadId) && store().unreadHoldId === activeId;

        if (isFromOther && isLooking && !keepsUnreadHold) {
          // Có tin mới đến lúc đang xem thì coi là đã xem hết, kể cả các tin vừa "Mark unread".
          store().setUnreadHoldId(null);
          store().markConversationRead(activeId);
          chatSocket.markAsRead({ conversationId: activeId });
        }
      }

      store().applyIncomingMessage(message, currentUserId, isLooking);

      if (!isFromOther) return;

      if (!message.threadId) {
        if (!(isActive && isLooking)) alertNewMessage(message);
        return;
      }

      const conversation = store().conversations.find(
        (item) => item.id === message.conversationId,
      );
      const isThreadOpen = store().threadRootId === message.threadId;
      if (
        conversation &&
        isThreadReplyForMe(message, conversation.type, currentUserId) &&
        !(isThreadOpen && isLooking)
      ) {
        alertNewMessage(message);
      }
    };

    const markActiveConversationReadIfViewing = () => {
      if (!isUserLookingAtApp()) return;

      const active = store().activeConversation();
      if (!active || active.unreadCount === 0) return;

      // Vừa "Mark unread" ở đoạn chat này thì đừng đánh dấu lại ngay (khoá được gỡ khi sang đoạn chat khác).
      if (store().unreadHoldId === active.id) return;

      store().markConversationRead(active.id);
      chatSocket.markAsRead({ conversationId: active.id });
    };

    document.addEventListener("visibilitychange", markActiveConversationReadIfViewing);
    window.addEventListener("focus", markActiveConversationReadIfViewing);

    // Truyền HÀM lấy token: socket tự nối lại sau khi rớt mạng và lúc đó phải gửi token mới nhất.
    chatSocket.connect(() => useAuthStore.getState().accessToken);

    // Bị từ chối ở handshake thì thử làm mới token MỘT lần rồi nối lại; vẫn bị từ chối thì đăng nhập lại, không lặp vô hạn.
    let triedRefresh = false;

    const unsubscribes = [
      chatSocket.on("presence:update", ({ userId, online }) => {
        store().setUserOnlineStatus(userId, online);
      }),

      // Server tự gửi danh sách này mỗi lần socket kết nối (kể cả khi nối lại).
      chatSocket.on("conversationUpdated", (conversation) => {
        store().upsertConversation(
          toUIConversation(conversation, currentUserId),
        );
      }),

      chatSocket.on("conversationRemoved", ({ conversationId }) => {
        store().removeConversation(conversationId);
      }),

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
        useSavedStore.getState().patchContent(message.id, message.content);
      }),

      chatSocket.on("messageDeleted", ({ messageId, threadId, thread }) => {
        store().removeMessage(messageId);
        if (threadId) store().setThreadSummary(threadId, thread ?? undefined);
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
                userName:
                  store()
                    .activeConversation()
                    ?.members.find((member) => member.id === userId)?.name ??
                  "Someone",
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

      chatSocket.on(
        "messagesUnread",
        ({ conversationId, userId, messageIds, mentionCount }) => {
          store().markMessagesUnread(
            conversationId,
            messageIds,
            userId,
            userId === currentUserId,
            mentionCount,
          );
        },
      ),

      chatSocket.on("userStatusUpdate", ({ userId, statusEmoji, statusText }) => {
        store().setUserStatus(userId, statusEmoji, statusText);

        if (userId === currentUserId) {
          useAuthStore.getState().updateStatus(statusEmoji, statusText);
        }
      }),

      chatSocket.on("userUpdated", ({ userId, name, avatar, deleted }) => {
        store().applyUserUpdate(userId, name, avatar ?? "", deleted);

        // Mình đổi ở tab hoặc máy khác.
        if (userId === currentUserId && !deleted) {
          useAuthStore.getState().updateProfile(name, avatar ?? "");
        }
      }),

      chatSocket.on("incomingCall", handleIncomingCall),
      chatSocket.on("callAccepted", (payload) => void handleCallAccepted(payload)),
      chatSocket.on("callSignal", (payload) => void handleCallSignal(payload)),
      chatSocket.on("callEnded", handleCallEnded),
      chatSocket.on("callAnsweredElsewhere", handleCallAnsweredElsewhere),

      // Nối lại sau khi rớt mạng: server đã gỡ cuộc gọi lúc socket cũ ngắt nên giữ lại chỉ là cuộc gọi "ma".
      chatSocket.onConnect(() => {
        triedRefresh = false;
        abandonCall("The call was interrupted by a connection problem.");
      }),

      // willRetry=true (rớt mạng) thì socket.io tự nối lại. Còn lại thường là access token hết hạn: làm mới rồi nối lại, không được thì đăng nhập lại.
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
      abandonCall();
      chatSocket.disconnect();
    };
  }, [currentUserId, hasToken, clearAuth]);
}
