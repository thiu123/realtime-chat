# CLAUDE.md — realtime-chat-backend

Backend của app chat realtime kiểu Slack: NestJS 11 + TypeORM + MySQL 8 + JWT + Socket.IO.
Frontend nằm ở `../realtime-chat` (Next.js).

## Người dùng và cách viết code

Chủ dự án **mới học backend**. Ưu tiên code đơn giản, dễ đọc hơn code ngắn hoặc "thông minh":
- Dùng `find`/`save`/`update`/`delete` của repository. Chỉ dùng `QueryBuilder` hoặc SQL thô khi thật sự cần, và phải giải thích bằng chú thích.
- Chú thích bằng **tiếng Việt**, giải thích "tại sao" và các bước, theo phong cách các file hiện có.
- Trả lời người dùng bằng tiếng Việt.

## Lệnh

```bash
npm run start:dev   # chạy dev, hot reload qua webpack (cổng 5000)
npm run build       # nest build — chạy trước khi báo xong
npx tsc --noEmit -p tsconfig.json
npx eslint src      # không sửa file; `npm run lint` thì CÓ --fix và sửa file
npm test            # unit test (jest)
npm run test:e2e    # cần MySQL đang chạy
```

## Cấu hình

Sao chép `.env.example` thành `.env`. Biến: `PORT`, `FRONTEND_URL`, `JWT_ACCESS_KEY`, `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, tuỳ chọn `DB_SYNCHRONIZE`.
- **Không đọc hay sửa `.env`** (chứa mật khẩu và khoá JWT). Nếu cần kiểm tra thì chỉ xem tên biến, ẩn giá trị.
- Database `realtime_chat` phải tạo sẵn với `utf8mb4` / `utf8mb4_unicode_ci`. Bảng thì TypeORM tự tạo (`synchronize` bật khi `NODE_ENV` khác `production`), chưa dùng migration.
- Mọi route REST có tiền tố `/api`. WebSocket **không** có tiền tố.

## Cấu trúc

Mỗi tính năng là một thư mục gồm module, controller, service, `dto/`, `entities/`:
- `auth/` — đăng ký, đăng nhập, JWT, guard
- `users/`, `conversations/` (chat 1-1), `messages/`
- `chat/` — `ChatGateway` (Socket.IO), `PresenceService` (ai đang online), `ws-auth.service.ts` (xác thực socket)

Bảng: `users`, `conversations`, `messages`, `conversation_participants` (bảng nối), `message_reads` (ai đã đọc tin nào). Khoá chính là UUID dạng chuỗi.

## Hợp đồng với frontend (đừng phá)

- Entity dùng thuộc tính `id`, nhưng `toJSON()` của từng entity trả về **`_id`** vì frontend đã viết theo định dạng đó. `senderId` là object user khi quan hệ `sender` được nạp; `readBy` là mảng id; `unreadCount` do `ConversationsService` tính.
- `User.toJSON()` không bao giờ trả `password`. Giữ nguyên.
- Tên sự kiện socket phải khớp `SOCKET_EVENTS` trong `../realtime-chat/src/services/socket.service.ts`. Đổi một bên thì phải đổi cả bên kia.

## Những chỗ dễ sai

- **Giữ các dòng kiểm tra `isUUID` trong service.** Payload WebSocket không qua `ValidationPipe`. Nếu `id` là `undefined` thì TypeORM bỏ điều kiện `where` và trả về dòng đầu tiên của bảng.
- Cột `created_at` / `updated_at` là `datetime(3)`, nên phải đặt `default` và `onUpdate` là `CURRENT_TIMESTAMP(3)`. TypeORM mặc định dùng `(6)`, MySQL sẽ báo `Invalid default value`.
- `conversations.last_message_id` cố ý **không có khoá ngoại** để tránh vòng tròn với `messages` khi xoá dây chuyền.
- Các khoá ngoại khác đều `ON DELETE CASCADE`: xoá user thì xoá luôn tin nhắn của họ.
- `participants` luôn kéo theo cột `password` của user trong câu SQL; chỉ `toJSON()` ngăn nó lộ ra. Đừng bỏ `toJSON()`.
- Đếm tin chưa đọc và đánh dấu đã đọc đang lọc bằng JavaScript (`message.isReadBy`). Với hàng chục nghìn tin thì nên chuyển lại sang một câu SQL đếm.
- Mongo đã được gỡ hết. Đừng thêm lại `mongoose` hay `@nestjs/mongoose`.
