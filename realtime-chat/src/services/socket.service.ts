import { io, Socket } from "socket.io-client";

import type {
  ApiMessage,
  ApiMessageReaction,
  MessageType,
} from "@/types/api";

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
  toggleReaction: "toggleReaction",
  typing: "typing",
  markAsRead: "markAsRead",
  markAsUnread: "markAsUnread",
  pinMessage: "pinMessage",
  updateStatus: "updateStatus",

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
} as const;

/** Bảng tra: tên sự kiện server gửi xuống -> kiểu dữ liệu kèm theo. */
interface ServerEventPayloads {
  "presence:update": { userId: string; online: boolean };
  "presence:list": { onlineUserIds: string[] };
  newMessage: ApiMessage;
  messageUpdated: ApiMessage;
  messageDeleted: { messageId: string };
  /** Luôn kèm TOÀN BỘ reaction hiện có của tin nhắn (không phải phần vừa thay đổi). */
  reactionUpdated: {
    conversationId: string;
    messageId: string;
    reactions: ApiMessageReaction[];
  };
  userTyping: { conversationId: string; userId: string; isTyping: boolean };
  messagesRead: { conversationId: string; userId: string; messageIds: string[] };
  /** `userId` vừa đánh dấu chưa đọc các tin này. Gửi tới mọi tab của cả hai người trong đoạn chat. */
  messagesUnread: { conversationId: string; userId: string; messageIds: string[] };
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
   *
   * Nhận HÀM lấy token thay vì chuỗi token: access token chỉ sống 15 phút và được làm mới ngầm,
   * mà socket tự nối lại sau khi rớt mạng. Nếu truyền chuỗi, lần nối lại sẽ gửi token cũ đã hết hạn.
   * Socket.IO gọi hàm này mỗi lần bắt tay, nên lúc nào cũng lấy được token mới nhất.
   */
  connect(getToken: () => string | null) {
    if (this.socket) return;

    this.socket = io(SOCKET_URL, {
      transports: ["websocket"],
      auth: (callback) => callback({ token: getToken() ?? "" }),
    });
  }

  /**
   * Nối lại bằng tay. Dùng sau khi làm mới token: server từ chối bắt tay thì Socket.IO không tự thử
   * lại (vì nó không phải lỗi mạng), nên phải gọi connect() lần nữa.
   */
  reconnect() {
    this.socket?.connect();
  }

  /** Lắng nghe lúc kết nối thành công (kể cả nối lại). */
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

  /**
   * Gửi tin nhắn và CHỜ server trả lời, để biết tin có được lưu không (ví dụ bị từ chối vì đã chặn
   * nhau). Từ chối thì Promise bị reject kèm câu báo lỗi của server. Tin mới hiện lên qua sự kiện
   * `newMessage`, không phải qua kết quả của hàm này.
   *
   * Ảnh: gửi `imageUrl` là đường dẫn trả về từ POST /uploads (không gửi base64 nữa).
   * File: `type = "file"` kèm `fileUrl`, `fileName`, `fileSize`.
   */
  sendMessage(payload: {
    conversationId: string;
    content: string;
    type: MessageType;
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

  /** Ghim hoặc bỏ ghim một tin. Kết quả về qua sự kiện `messageUpdated` (có `pinnedAt`). */
  pinMessage(payload: { messageId: string; pinned: boolean }) {
    return this.request(SOCKET_EVENTS.pinMessage, payload);
  }

  /**
   * Đánh dấu chưa đọc từ một tin của người kia trở xuống. Giao diện đổi khi nhận `messagesUnread`
   * (server gửi cả cho người vừa bấm).
   */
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

  /** Thả emoji vào tin nhắn, hoặc gỡ nếu mình đã thả rồi. Kết quả về qua sự kiện reactionUpdated. */
  toggleReaction(payload: { messageId: string; emoji: string }) {
    this.emit(SOCKET_EVENTS.toggleReaction, payload);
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

  /**
   * Gửi một sự kiện và chờ phản hồi (ack) của server. Server trả `{ status: "error", message }`
   * thì reject với đúng câu đó; quá 5 giây không thấy trả lời cũng reject.
   */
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
