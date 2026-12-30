import { io, Socket } from "socket.io-client";

import type {
  ApiConversation,
  ApiIncomingCall,
  ApiMessage,
  ApiMessageReaction,
  CallEndReason,
  CallSignalData,
  MessageType,
  ThreadSummary,
} from "@/types/api";

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL;

// Phải khớp @SubscribeMessage / server.emit() trong backend (chat.gateway.ts).
export const SOCKET_EVENTS = {
  // Client -> Server
  joinConversation: "joinConversation",
  sendMessage: "sendMessage",
  updateMessage: "updateMessage",
  deleteMessage: "deleteMessage",
  toggleReaction: "toggleReaction",
  typing: "typing",
  markAsRead: "markAsRead",
  markAsUnread: "markAsUnread",
  pinMessage: "pinMessage",
  updateStatus: "updateStatus",
  callInvite: "callInvite",
  callAccept: "callAccept",
  callEnd: "callEnd",
  // Cùng tên ở cả hai chiều: client gửi SDP / ICE lên, server chuyển tiếp xuống tab của người kia.
  callSignal: "callSignal",

  // Server -> Client
  presenceUpdate: "presence:update",
  presenceList: "presence:list",
  newMessage: "newMessage",
  messageUpdated: "messageUpdated",
  messageDeleted: "messageDeleted",
  reactionUpdated: "reactionUpdated",
  userTyping: "userTyping",
  messagesRead: "messagesRead",
  messagesUnread: "messagesUnread",
  userStatusUpdate: "userStatusUpdate",
  userUpdated: "userUpdated",
  conversationUpdated: "conversationUpdated",
  conversationRemoved: "conversationRemoved",
  incomingCall: "incomingCall",
  callAccepted: "callAccepted",
  callAnsweredElsewhere: "callAnsweredElsewhere",
  callEnded: "callEnded",
} as const;

interface ServerEventPayloads {
  "presence:update": { userId: string; online: boolean };
  "presence:list": { onlineUserIds: string[] };
  newMessage: ApiMessage;
  messageUpdated: ApiMessage;
  // Tin bị xoá nằm trong thread thì kèm threadId và tóm tắt mới (null nếu không còn trả lời).
  messageDeleted: {
    messageId: string;
    threadId: string | null;
    thread: ThreadSummary | null;
  };
  // Luôn kèm TOÀN BỘ reaction hiện có của tin, không phải phần vừa đổi.
  reactionUpdated: {
    conversationId: string;
    messageId: string;
    reactions: ApiMessageReaction[];
  };
  userTyping: { conversationId: string; userId: string; isTyping: boolean };
  messagesRead: { conversationId: string; userId: string; messageIds: string[] };
  // userId là người vừa đánh dấu chưa đọc; gửi tới mọi tab của cả hai người.
  messagesUnread: {
    conversationId: string;
    userId: string;
    messageIds: string[];
    mentionCount: number;
  };
  userStatusUpdate: { userId: string; statusEmoji: string; statusText: string };
  // Ai đó đổi tên / ảnh đại diện, hoặc xoá tài khoản (deleted).
  userUpdated: {
    userId: string;
    name: string;
    avatar: string | null;
    deleted: boolean;
  };
  // Channel được tạo, đổi tên / mô tả hoặc đổi thành viên; không kèm unreadCount.
  conversationUpdated: ApiConversation;
  // Mình rời / bị xoá khỏi channel, hoặc channel bị xoá.
  conversationRemoved: { conversationId: string };
  incomingCall: ApiIncomingCall;
  // Người kia đã nghe máy: người gọi bắt đầu tạo offer.
  callAccepted: { callId: string };
  // Một tab khác của mình đã nghe máy, tab này tắt chuông.
  callAnsweredElsewhere: { callId: string };
  callEnded: { callId: string; reason: CallEndReason };
  callSignal: { callId: string; data: CallSignalData };
}

type ServerEventName = keyof ServerEventPayloads & string;

class ChatSocket {
  private socket: Socket | null = null;

  // Nhận HÀM lấy token vì access token sống 15 phút: truyền chuỗi thì lần nối lại sẽ gửi token cũ đã hết hạn.
  connect(getToken: () => string | null) {
    if (this.socket) return;

    this.socket = io(SOCKET_URL, {
      transports: ["websocket"],
      auth: (callback) => callback({ token: getToken() ?? "" }),
    });
  }

  // Nối lại bằng tay sau khi làm mới token: server từ chối handshake thì Socket.IO không tự thử lại.
  reconnect() {
    this.socket?.connect();
  }

  onConnect(handler: () => void) {
    this.socket?.on("connect", handler);

    return () => {
      this.socket?.off("connect", handler);
    };
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
  }

  on<Event extends ServerEventName>(
    event: Event,
    handler: (payload: ServerEventPayloads[Event]) => void,
  ) {
    // socket.io khai báo listener kiểu (...args: any[]); ép kiểu một lần ở đây.
    const eventName: string = event;
    const listener = handler as (...args: unknown[]) => void;

    this.socket?.on(eventName, listener);

    return () => {
      this.socket?.off(eventName, listener);
    };
  }

  // willRetry=false: server từ chối ở handshake (token sai/hết hạn) nên phải đăng nhập lại; true: socket.io tự thử lại.
  onConnectError(handler: (error: Error, willRetry: boolean) => void) {
    const listener = (error: Error) => {
      handler(error, this.socket?.active ?? false);
    };

    this.socket?.on("connect_error", listener);

    return () => {
      this.socket?.off("connect_error", listener);
    };
  }

  joinConversation(conversationId: string) {
    this.emit(SOCKET_EVENTS.joinConversation, { conversationId });
  }

  // Chờ ack của server để biết tin có được lưu không (từ chối thì reject). Tin mới hiện qua sự kiện newMessage.
  sendMessage(payload: {
    conversationId: string;
    content: string;
    type: MessageType;
    replyToId?: string;
    threadId?: string;
    imageUrl?: string;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
  }) {
    return this.request<{ message?: ApiMessage }>(
      SOCKET_EVENTS.sendMessage,
      payload,
    );
  }

  // Kết quả về qua sự kiện messageUpdated.
  pinMessage(payload: { messageId: string; pinned: boolean }) {
    return this.request(SOCKET_EVENTS.pinMessage, payload);
  }

  // Giao diện đổi khi nhận messagesUnread (server gửi cả cho người vừa bấm).
  markAsUnread(payload: { messageId: string }) {
    return this.request<{ messageIds: string[] }>(
      SOCKET_EVENTS.markAsUnread,
      payload,
    );
  }

  updateMessage(payload: { messageId: string; content: string }) {
    this.emit(SOCKET_EVENTS.updateMessage, payload);
  }

  deleteMessage(payload: { messageId: string }) {
    this.emit(SOCKET_EVENTS.deleteMessage, payload);
  }

  toggleReaction(payload: { messageId: string; emoji: string }) {
    this.emit(SOCKET_EVENTS.toggleReaction, payload);
  }

  setTyping(payload: { conversationId: string; isTyping: boolean }) {
    this.emit(SOCKET_EVENTS.typing, payload);
  }

  markAsRead(payload: { conversationId: string }) {
    this.emit(SOCKET_EVENTS.markAsRead, payload);
  }

  // Trả callId ngay khi server bắt đầu đổ chuông; reject nếu người kia offline, bận hoặc đã chặn nhau.
  callInvite(payload: { conversationId: string; video: boolean }) {
    return this.request<{ callId: string }>(SOCKET_EVENTS.callInvite, payload);
  }

  callAccept(payload: { callId: string }) {
    return this.request(SOCKET_EVENTS.callAccept, payload);
  }

  // Huỷ, từ chối hay cúp máy đều dùng chung: server tự suy ra lý do.
  callEnd(payload: { callId: string }) {
    return this.request(SOCKET_EVENTS.callEnd, payload);
  }

  callSignal(payload: { callId: string; data: CallSignalData }) {
    return this.request(SOCKET_EVENTS.callSignal, payload);
  }

  // Chờ server trả lời để hộp thoại biết lưu thành công hay thất bại.
  updateStatus(payload: { statusEmoji: string; statusText: string }) {
    return new Promise<void>((resolve, reject) => {
      if (!this.socket) {
        reject(new Error("Not connected to the server"));
        return;
      }

      // timeout(5000): quá 5 giây không thấy server trả lời thì coi như thất bại.
      this.socket
        .timeout(5000)
        .emit(
          SOCKET_EVENTS.updateStatus,
          payload,
          (
            error: Error | null,
            response?: { status: string; message?: string },
          ) => {
            if (error) {
              reject(new Error("The server did not respond"));
            } else if (response?.status !== "updated") {
              reject(new Error(response?.message ?? "Could not save the status"));
            } else {
              resolve();
            }
          },
        );
    });
  }

  // Chờ ack của server: status "error" hoặc quá 5 giây thì reject.
  private request<Response extends object = object>(
    event: string,
    payload: unknown,
  ) {
    return new Promise<Response>((resolve, reject) => {
      if (!this.socket) {
        reject(new Error("Not connected to the server"));
        return;
      }

      this.socket
        .timeout(5000)
        .emit(
          event,
          payload,
          (
            error: Error | null,
            response?: { status?: string; message?: string },
          ) => {
            if (error) {
              reject(new Error("The server did not respond"));
            } else if (response?.status === "error") {
              reject(new Error(response.message ?? "Something went wrong"));
            } else {
              resolve((response ?? {}) as Response);
            }
          },
        );
    });
  }

  private emit(event: string, payload?: unknown) {
    this.socket?.emit(event, payload);
  }
}

export const chatSocket = new ChatSocket();
