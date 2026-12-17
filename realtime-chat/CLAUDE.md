# CLAUDE.md — realtime-chat (frontend)

Giao diện app chat realtime, bố cục kiểu Slack, sẽ phát triển dần thành "Slack-like".
Next.js 16 (app router) + React 19 + Tailwind 4 + shadcn/Radix + zustand + axios + socket.io-client.
Backend nằm ở `../realtime-chat-backend` (NestJS, cổng 5000).

## Người dùng

Chủ dự án mới học backend. Trả lời bằng **tiếng Việt**. Chú thích trong code cũng bằng tiếng Việt, giải thích "tại sao".

## Lệnh

```bash
npm run dev      # cổng 3000
npm run build    # chạy trước khi báo xong
npm run lint
npx tsc --noEmit
```
Chưa có test tự động.

## Cấu hình

`.env.local` có `NEXT_PUBLIC_API_URL` (ví dụ `http://localhost:5000/api`) và `NEXT_PUBLIC_SOCKET_URL` (ví dụ `http://localhost:5000`, **không** có `/api`). Không đọc hay in giá trị các file `.env*`.
Alias import: `@/*` trỏ tới `src/*`.

## Cấu trúc `src/`

- `app/` — route (`/`, `/login`, `/signup`), `layout.tsx`, `globals.css`, `tokens.css`, `base.css`
- `components/chat/` — toàn bộ giao diện chat (sidebar, danh sách tin, ô nhập, modal...)
- `components/auth/` — các mảnh dùng chung cho trang đăng nhập và đăng ký
- `components/ui/` — nút, input, dialog, `form-error`... theo kiểu shadcn; dùng được ở mọi nơi. Thiếu component nào thì thêm bằng `npx shadcn add <tên>`
- `hooks/` — logic gắn với giao diện (`useChatSocket`, `useChatData`, `useChatActions`, `useRequireAuth`...)
- `services/` — gọi API (`auth.service`, `chat.service`) và socket (`socket.service`)
- `stores/` — zustand: `auth.store` (user + token), `chat.store`
- `lib/` — `axios.ts`, `chat-mappers.ts` (đổi dữ liệu API sang kiểu của UI), `format-message.tsx`, `files.ts`, `emojis.ts`, `errors.ts`, `utils.ts`
- `types/` — `api.ts` (hình dạng dữ liệu backend), `chat.ts` (kiểu của UI)

Quy ước:
- Tên file component trùng tên component nó export (`ChatAvatar.tsx` export `ChatAvatar`); riêng `components/ui/` viết thường kiểu shadcn.
- Chiều phụ thuộc: `app` → `components` → `hooks` → `services` / `stores` → `lib` → `types`. `components/chat` và `components/auth` không import lẫn nhau; thứ dùng chung đặt ở `components/ui` hoặc `lib`.
- Kiểu dữ liệu dùng ở nhiều nơi đặt trong `types/`, không khai báo trong store hay service.

## Hợp đồng với backend (đừng phá)

- Dữ liệu API là entity nguyên dạng của backend: id ở `id`, cột trống là `null`, `senderId` là chuỗi id, người đã đọc nằm ở `reads: [{ userId }]`. Việc đổi sang kiểu của UI (`readBy`, bỏ `null`...) nằm trong `lib/chat-mappers.ts`.
- Token lưu trong localStorage khoá `auth-store` (zustand persist). `lib/axios.ts` đọc từ đó để gắn header `Authorization`, và gặp 401 thì chuyển về `/login`.
- Tên sự kiện socket nằm trong `SOCKET_EVENTS` (`services/socket.service.ts`) và phải khớp `@SubscribeMessage` / `emit` ở `chat.gateway.ts` bên backend. Đổi một bên thì đổi cả bên kia.
- Lịch sử tin nhắn được tải theo trang (`getMessages` trả `{ messages, hasMore }`, `MESSAGE_PAGE_SIZE = 30`). Trang mới nhất do `useChatData` tải, các trang cũ hơn do `useOlderMessages` tải khi cuộn lên đầu, dùng id tin cũ nhất đang hiện làm mốc `before`.
- Server tự gửi `presence:list` mỗi lần socket kết nối (kể cả nối lại), client không cần hỏi.
- Backend dùng MySQL, id là UUID dạng chuỗi.

## Thiết kế (theme Coral, từ Hallmark)

- Màu và font **chỉ** đi qua token trong `src/app/tokens.css` (`paper`, `ink`, `board`, `cotton`, `rule`, `muted`, `error`, `focus`, `rounded-card`, `rounded-input`...). Không viết màu hay `font-family` trực tiếp trong component.
- Bố cục: thanh trên cùng màu `ink-board`, sidebar, vùng chat, panel chi tiết. Trang đăng nhập/đăng ký dùng `AuthLayout` (thẻ `bg-cotton` trên nền `bg-paper`).
- Không dùng emoji làm icon (icon dùng `lucide-react`; danh sách emoji của ô chọn nằm ở `lib/emojis.ts`).
- Nhãn, tiêu đề cột, tag: chữ thường hoặc viết hoa chữ đầu, **không** `uppercase` hay `tracking-widest`.
- Hiệu ứng quay dùng `motion-safe:animate-spin`. Chỉ animate `transform` và `opacity`, không `transition: all`.
- Không bịa số liệu, lời chứng thực, logo hay đường dẫn tới trang chưa tồn tại (như Điều khoản).
- Tailwind v4: `outline-none` sẽ **vô hiệu hoá** `focus-visible:outline-*`. Đừng dùng nó trên phần tử có thể focus.
- Thư mục `.hallmark/` là nhật ký của skill thiết kế; không sửa tay.

## Lưu ý

- Next.js 16 và React 19 có thay đổi so với bản cũ. Không chắc API nào thì tra tài liệu chính thức của Next.js 16 hoặc kiểm tra bằng `npm run build`, đừng đoán theo bản cũ.
- Nút đăng nhập mạng xã hội đã bị bỏ vì backend chưa có OAuth. Chỉ thêm lại khi backend hỗ trợ.
