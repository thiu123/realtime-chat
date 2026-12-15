# Realtime Chat - Backend (NestJS)

Backend cho ứng dụng chat realtime: đăng ký / đăng nhập bằng JWT, nhắn tin 1-1,
báo "đang gõ", trạng thái online và đã xem.

- REST API: dùng cho các việc không cần realtime (đăng nhập, tải lịch sử tin nhắn...).
- WebSocket (Socket.IO): dùng cho những việc cần hiện ngay lập tức (tin nhắn mới,
  đang gõ, online/offline).

## 1. Chạy thử

```bash
npm install
npm run start:dev     # có hot reload
```

Cần MySQL 8.0 trở lên. Tạo sẵn một database rỗng (bảng sẽ được tự tạo khi chạy lần đầu):

```sql
CREATE DATABASE realtime_chat CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Sao chép `.env.example` thành `.env` ở thư mục gốc của backend rồi điền thông tin kết nối:

```env
PORT=5000
JWT_ACCESS_KEY=doi-thanh-chuoi-bi-mat-cua-ban
FRONTEND_URL=http://localhost:3000

DB_HOST=localhost
DB_PORT=3306
DB_USERNAME=root
DB_PASSWORD=mat-khau-mysql-cua-ban
DB_NAME=realtime_chat
```

Kiểm tra server đã sống chưa: mở `http://localhost:5000/api/health`.

> Bảng được tự tạo theo các file `entities/*.ts` (`synchronize`). Cách này tiện khi đang
> phát triển nhưng có thể làm mất dữ liệu khi sửa entity, nên mặc định bị tắt khi
> `NODE_ENV=production`. Khi chạy thật hãy dùng migration của TypeORM.

## 2. Cấu trúc thư mục

Mỗi thư mục trong `src/` là một **module** của NestJS. Một module thường có đủ 4 phần:

| Tệp | Vai trò |
| --- | --- |
| `*.module.ts` | Khai báo module có gì, import gì, export gì cho module khác dùng |
| `*.controller.ts` | Nhận request HTTP, không chứa logic, chỉ gọi xuống service |
| `*.service.ts` | Logic nghiệp vụ + truy vấn database |
| `entities/*.ts` | Mô tả cấu trúc bảng trong MySQL (TypeORM) |
| `dto/*.ts` | Mô tả + kiểm tra dữ liệu client gửi lên |

```
src/
├── main.ts                 # khởi động app: CORS, prefix /api, ValidationPipe
├── app.module.ts           # module gốc, gom tất cả module con
├── app.controller.ts       # GET /api/health
├── auth/                   # đăng ký, đăng nhập, JWT
│   ├── auth.constants.ts   # khoá bí mật + thời hạn token (dùng chung 1 chỗ)
│   ├── decorators/         # @CurrentUser() - lấy user đang đăng nhập
│   ├── guards/             # JwtAuthGuard - chặn request không có token
│   └── strategies/         # JwtStrategy - kiểm tra token hợp lệ
├── users/                  # người dùng
├── conversations/          # cuộc trò chuyện giữa 2 người
├── messages/               # tin nhắn
└── chat/                   # WebSocket
    ├── chat.gateway.ts     # "controller" của WebSocket
    ├── chat.types.ts       # kiểu dữ liệu của các sự kiện socket
    └── presence.service.ts # ghi nhớ ai đang online
```

Luồng của một request HTTP:

```
Client -> Guard (nếu có) -> ValidationPipe (kiểm tra DTO) -> Controller -> Service -> MySQL
```

## 3. REST API

Tất cả đều bắt đầu bằng `/api`.

| Method | Đường dẫn | Ghi chú |
| --- | --- | --- |
| GET | `/health` | kiểm tra server |
| POST | `/auth/signup` | `{ name?, email, password }` -> trả về `access_token` |
| POST | `/auth/login` | `{ email, password }` -> trả về `access_token` |
| GET | `/auth/profile` | cần header `Authorization: Bearer <token>` |
| GET | `/users` | danh sách người dùng |
| GET | `/users/:id` | |
| PATCH | `/users/:id` | `{ name?, avatar? }` |
| PATCH | `/users/:id/avatar` | `{ avatar }` (ảnh base64) |
| DELETE | `/users/:id` | |
| GET | `/conversations?userId=` | kèm `unreadCount` của từng cuộc trò chuyện |
| POST | `/conversations` | `{ userId, participantId }` - có rồi thì trả về, chưa có thì tạo |
| GET | `/conversations/:id` | |
| DELETE | `/conversations/:id` | |
| GET | `/messages/conversation/:conversationId` | lịch sử tin nhắn |
| GET | `/messages/:id` | |
| PATCH | `/messages/:id` | cần token, chỉ sửa được tin của mình |
| DELETE | `/messages/:id` | cần token, chỉ xoá được tin của mình |

## 4. Sự kiện WebSocket

Client gửi lên:

| Sự kiện | Dữ liệu |
| --- | --- |
| `presence:online` | `{ userId }` |
| `joinConversation` | `{ conversationId }` |
| `sendMessage` | `{ conversationId, senderId, content?, type?, imageUrl? }` |
| `updateMessage` | `{ conversationId, messageId, senderId, content }` |
| `deleteMessage` | `{ conversationId, messageId, senderId }` |
| `typing` | `{ conversationId, userId, isTyping }` |
| `markAsRead` | `{ conversationId, userId }` |

Server gửi xuống:

| Sự kiện | Dữ liệu |
| --- | --- |
| `presence:update` | `{ userId, online }` |
| `presence:list` | `{ onlineUserIds }` |
| `newMessage` | tin nhắn vừa tạo |
| `messageUpdated` | tin nhắn sau khi sửa |
| `messageDeleted` | `{ messageId }` |
| `userTyping` | `{ conversationId, userId, isTyping }` |
| `messagesRead` | `{ conversationId, userId, messageIds }` |

## 5. Lệnh hay dùng

```bash
npm run start:dev    # chạy dev, tự nạp lại code
npm run build        # build ra thư mục dist/
npm run start:prod   # chạy bản đã build
npm run lint         # kiểm tra + tự sửa lỗi code style
npm test             # chạy unit test
npm run test:e2e     # chạy test e2e (cần MySQL)
```

## 6. Điểm cần làm thêm nếu đưa lên production

- Socket đang tin tưởng `senderId` / `userId` do client gửi lên; nên xác thực JWT
  ngay khi socket kết nối rồi lấy id từ token.
- Các route `GET /users`, `/conversations`, `/messages/...` chưa yêu cầu đăng nhập.
- `PresenceService` lưu trong RAM nên chỉ đúng khi chạy 1 server; chạy nhiều server
  thì cần chuyển sang Redis.
- Ảnh đang lưu base64 ngay trong MySQL (cột LONGTEXT); nên đổi sang lưu file/CDN.
