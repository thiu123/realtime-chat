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
- `auth/` — đăng ký, đăng nhập, JWT; có thêm `guards/`, `strategies/`, `decorators/`, `interfaces/`
  - Rate limit: `signup` và `login` gắn `ThrottlerGuard` (`@nestjs/throttler`), mỗi IP tối đa 10 lần/phút, vượt thì trả 429. Số liệu ở `auth.constants.ts`. Nếu deploy sau reverse proxy (nginx, Vercel…) thì phải bật `trust proxy`, không thì mọi người dùng chung một IP của proxy.
- `users/`, `conversations/` (chat 1-1), `messages/`
- `chat/` — `ChatGateway` (Socket.IO), `PresenceService` (ai đang online), `ws-auth.service.ts` (xác thực socket), `chat.types.ts` (kiểu payload)

Gateway và controller chỉ điều phối: nhận dữ liệu, gọi service, trả kết quả. Truy vấn database và kiểm tra quyền (ví dụ `ConversationsService.findByIdForUser`) nằm trong service.

Bảng: `users`, `conversations`, `messages`, `conversation_participants` (bảng nối), `message_reads` (ai đã đọc tin nào). Khoá chính là UUID dạng chuỗi.

## Hợp đồng với frontend (đừng phá)

- Entity được trả **nguyên dạng** cho client (không còn `toJSON()` đổi tên field): id nằm ở `id`, cột trống là `null`, `senderId` luôn là chuỗi id, `sender` / `reads` / `participants` chỉ có khi truy vấn nạp kèm quan hệ. `unreadCount` do `ConversationsService` tính. Việc đổi sang dạng UI cần nằm ở frontend (`lib/chat-mappers.ts`).
- Cột `User.password` có `select: false` nên không bao giờ bị lấy ra, kể cả qua `participants` / `sender`. Giữ nguyên. Chỉ `UsersService.findByEmail` chọn lấy password (để đăng nhập); không trả kết quả đó thẳng cho client.
- Tên sự kiện socket phải khớp `SOCKET_EVENTS` trong `../realtime-chat/src/services/socket.service.ts`. Đổi một bên thì phải đổi cả bên kia.
- `GET /api/messages/conversation/:id?before=<messageId>&limit=30` trả `{ messages, hasMore }` (không phải mảng): `messages` xếp cũ -> mới, `hasMore` cho biết còn tin cũ hơn. Không có `before` thì lấy trang mới nhất. Mốc `before` đã bị xoá thì trả 404.

## Những chỗ dễ sai

- **Giữ các dòng kiểm tra `isUUID` trong service.** Payload WebSocket không qua `ValidationPipe`. Nếu `id` là `undefined` thì TypeORM bỏ điều kiện `where` và trả về dòng đầu tiên của bảng.
- Cột `created_at` / `updated_at` là `datetime(3)`, nên phải đặt `default` và `onUpdate` là `CURRENT_TIMESTAMP(3)`. TypeORM mặc định dùng `(6)`, MySQL sẽ báo `Invalid default value`.
- `conversations.last_message_id` cố ý **không có khoá ngoại** để tránh vòng tròn với `messages` khi xoá dây chuyền.
- Các khoá ngoại khác đều `ON DELETE CASCADE`: xoá user thì xoá luôn tin nhắn của họ.
- Đếm tin chưa đọc và đánh dấu đã đọc đang lọc bằng JavaScript (`message.isReadBy`). Với hàng chục nghìn tin thì nên chuyển lại sang một câu SQL đếm.
- Mongo đã được gỡ hết. Đừng thêm lại `mongoose` hay `@nestjs/mongoose`.
