import { io, Socket } from "socket.io-client";

import type { ApiMessage, MessageType } from "@/types/api";

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL;

/**
 * Tên các sự kiện WebSocket, phải khớp chính xác với @SubscribeMessage
 * và server.emit() bên backend (xem realtime-chat-backend/src/chat/chat.gateway.ts).
 */
export const SOCKET_EVENTS = {
  // Client -> Server
  joinConversation: "joinConversation",
  sendMessage: "sendMessage",
  updateMessage: "updateMessage",
  deleteMessage: "deleteMessage",
  typing: "typing",
  markAsRead: "markAsRead",
  updateStatus: "updateStatus",

  // Server -> Client
  presenceUpdate: "presence:update",
  presenceList: "presence:list",
  newMessage: "newMessage",
  messageUpdated: "messageUpdated",
  messageDeleted: "messageDeleted",
  userTyping: "userTyping",
  messagesRead: "messagesRead",
  userStatusUpdate: "userStatusUpdate",
} as const;

/** Bảng tra: tên sự kiện server gửi xuống -> kiểu dữ liệu kèm theo. */
interface ServerEventPayloads {
  "presence:update": { userId: string; online: boolean };
  "presence:list": { onlineUserIds: string[] };
  newMessage: ApiMessage;
  messageUpdated: ApiMessage;
  messageDeleted: { messageId: string };
  userTyping: { conversationId: string; userId: string; isTyping: boolean };
  messagesRead: { conversationId: string; userId: string; messageIds: string[] };
  userStatusUpdate: { userId: string; statusEmoji: string; statusText: string };
}

type ServerEventName = keyof ServerEventPayloads & string;

/**
 * Bọc socket.io-client lại thành một đối tượng duy nhất cho cả app.
 *
 * Ưu điểm so với việc gọi `socket.emit("sendMessage", ...)` rải rác trong component:
 * tên sự kiện và hình dạng dữ liệu chỉ khai báo ở một chỗ, gõ sai là TypeScript báo ngay.
 */
class ChatSocket {
  private socket: Socket | null = null;

  /**
   * Mở kết nối. Gọi nhiều lần cũng chỉ tạo một socket duy nhất.
   *
   * Token đi kèm ngay trong handshake: server xác thực một lần lúc kết nối rồi
   * nhớ userId cho cả phiên, nên các emit bên dưới không cần gửi id nữa.
   */
  connect(token: string) {
    if (this.socket) return;

    this.socket = io(SOCKET_URL, {
      transports: ["websocket"],
      auth: { token },
    });
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
  }

  /** Lắng nghe sự kiện từ server. Trả về hàm để huỷ lắng nghe. */
  on<Event extends ServerEventName>(
    event: Event,
    handler: (payload: ServerEventPayloads[Event]) => void,
  ) {
    // socket.io khai báo listener kiểu (...args: any[]), còn ta muốn chỉ nhận
    // đúng một payload đã biết kiểu -> ép kiểu một lần duy nhất ở đây.
    const eventName: string = event;
    const listener = handler as (...args: unknown[]) => void;

    this.socket?.on(eventName, listener);

    return () => {
      this.socket?.off(eventName, listener);
    };
  }

  /**
   * Lắng nghe lúc không kết nối được.
   *
   * `willRetry` phân biệt hai tình huống rất khác nhau:
   * - true: server chưa lên / mất mạng -> socket.io tự thử lại, không cần làm gì.
   * - false: server từ chối ngay ở handshake (token sai/hết hạn) -> phải đăng nhập lại.
   */
  onConnectError(handler: (error: Error, willRetry: boolean) => void) {
    const listener = (error: Error) => {
      handler(error, this.socket?.active ?? false);
    };

    this.socket?.on("connect_error", listener);

    return () => {
      this.socket?.off("connect_error", listener);
    };
  }

  // --- Các việc client gửi lên server -----------------------------------

  /** Vào "phòng" của một cuộc trò chuyện để nhận sự kiện của riêng phòng đó. */
  joinConversation(conversationId: string) {
    this.emit(SOCKET_EVENTS.joinConversation, { conversationId });
  }

  sendMessage(payload: {
    conversationId: string;
    content: string;
    type: MessageType;
    imageUrl?: string;
  }) {
    this.emit(SOCKET_EVENTS.sendMessage, payload);
  }

  updateMessage(payload: { messageId: string; content: string }) {
    this.emit(SOCKET_EVENTS.updateMessage, payload);
  }

  deleteMessage(payload: { messageId: string }) {
    this.emit(SOCKET_EVENTS.deleteMessage, payload);
  }

  setTyping(payload: { conversationId: string; isTyping: boolean }) {
    this.emit(SOCKET_EVENTS.typing, payload);
  }

  markAsRead(payload: { conversationId: string }) {
    this.emit(SOCKET_EVENTS.markAsRead, payload);
  }

  /**
   * Đổi trạng thái cá nhân. Gửi chuỗi rỗng cho cả hai để xoá trạng thái.
   *
   * Khác các hàm bên trên (gửi xong là thôi), hàm này CHỜ server trả lời để
   * hộp thoại biết lưu thành công hay thất bại.
   */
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

  private emit(event: string, payload?: unknown) {
    this.socket?.emit(event, payload);
  }
}

export const chatSocket = new ChatSocket();
