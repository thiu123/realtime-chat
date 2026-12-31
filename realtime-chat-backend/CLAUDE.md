# CLAUDE.md — realtime-chat-backend

Backend của app chat realtime kiểu Slack: NestJS 11 + TypeORM + MySQL 8 + JWT + Socket.IO.
Frontend nằm ở `../realtime-chat` (Next.js).

## Người dùng và cách viết code

Chủ dự án **mới học backend**. Ưu tiên code đơn giản, dễ đọc hơn code ngắn hoặc "thông minh":
- Dùng `find`/`save`/`update`/`delete` của repository. Chỉ dùng `QueryBuilder` hoặc SQL thô khi thật sự cần, và phải giải thích bằng chú thích.
- **Ít comment.** Chỉ viết khi giải thích một "tại sao" mà đọc code không thể biết (bẫy, ràng buộc ẩn), tối đa một dòng tiếng Việt. Không viết JSDoc nhắc lại tên hàm, không viết "bước 1, bước 2". Chủ dự án đã yêu cầu bớt comment.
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

Sao chép `.env.example` thành `.env`. Biến: `PORT`, `FRONTEND_URL`, `JWT_ACCESS_KEY`, `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, tuỳ chọn `DB_SYNCHRONIZE`, `UPLOAD_DIR` (thư mục lưu tệp upload, mặc định `./uploads`, đã nằm trong `.gitignore`).
- **Không đọc hay sửa `.env`** (chứa mật khẩu và khoá JWT). Nếu cần kiểm tra thì chỉ xem tên biến, ẩn giá trị.
- Database `slack_clone` phải tạo sẵn với `utf8mb4` / `utf8mb4_unicode_ci`. Bảng thì TypeORM tự tạo (`synchronize` bật khi `NODE_ENV` khác `production`), chưa dùng migration.
- Mọi route REST có tiền tố `/api`. WebSocket **không** có tiền tố.

## Cấu trúc

Mỗi tính năng là một thư mục gồm module, controller, service, `dto/`, `entities/`:
- `auth/` — đăng ký, đăng nhập, JWT, refresh token, đổi mật khẩu; có thêm `guards/`, `strategies/`, `decorators/`, `interfaces/`
  - Rate limit: `signup` và `login` gắn `ThrottlerGuard` (`@nestjs/throttler`), mỗi IP tối đa 10 lần/phút, vượt thì trả 429. Số liệu ở `auth.constants.ts`. Nếu deploy sau reverse proxy (nginx, Vercel…) thì phải bật `trust proxy`, không thì mọi người dùng chung một IP của proxy.
- `users/`, `conversations/` (chat 1-1 và channel), `messages/`
- `bookmarks/` (lưu tin để xem sau, riêng tư từng người), `moderation/` (chặn / báo cáo người dùng), `uploads/` (tải tệp lên đĩa và phát lại; không có service/entity)
- `chat/` — `ChatGateway` (Socket.IO: kết nối, presence, tin nhắn), `PresenceService` (ai đang online; `onDisconnected` cho nơi khác biết socket vừa ngắt), `ws-auth.service.ts` (xác thực socket), `chat.types.ts` (kiểu payload), `chat.helpers.ts` (`getUserId`, `getUserRoom`, `unauthorized`, `toErrorResponse` dùng chung cho mọi gateway)
  - `chat/calls/` — `CallsGateway` (bốn event `call*`, tự nghe `PresenceService.onDisconnected` để kết thúc cuộc gọi khi socket ngắt) và `CallsService` (cuộc gọi đang diễn ra, trong RAM). Gateway mới thì tạo thêm gateway riêng như vậy, không nhét vào `ChatGateway`; các gateway chung một server Socket.IO nên tên event vẫn là một không gian chung.

**Quyền truy cập REST** (có test ở `src/auth/protected-routes.spec.ts`):
- Mọi route của `users`, `conversations`, `messages` đều gắn `JwtAuthGuard` ở cấp class. Chỉ `auth/signup`, `auth/login`, `health` là mở.
- "Mình là ai" luôn lấy từ token (`@CurrentUser()`), **không bao giờ** từ query/body/URL. `GET /api/conversations` không nhận `?userId=`; `POST /api/conversations` chỉ nhận `{ participantId }`.
- Đọc cuộc trò chuyện hoặc tin nhắn: phải là thành viên (`ConversationsService.findOneForUser`), người ngoài nhận 404 như thể không tồn tại.
- Sửa user: chỉ chính mình (`UsersService.assertIsSelf`, trả 403). Không có route xoá thẳng user; xoá tài khoản đi qua `DELETE /api/auth/account`.
- `UsersModule` không import `AuthModule` (sẽ vòng tròn); `JwtAuthGuard` vẫn chạy vì Passport đăng ký `JwtStrategy` cho cả app.

Gateway và controller chỉ điều phối: nhận dữ liệu, gọi service, trả kết quả. Truy vấn database và kiểm tra quyền (ví dụ `ConversationsService.findByIdForUser`) nằm trong service.

Bảng: `users`, `conversations` (cột `type` = `direct` | `channel`; channel có thêm `name` duy nhất, `description`, `is_private`, `created_by_id`), `messages`, `conversation_participants` (bảng nối), `channel_admins` (quản trị viên channel), `message_reads` (ai đã đọc tin nào), `message_reactions` (ai thả emoji nào vào tin nào; khoá chính gồm cả 3 cột), `message_mentions` (tin nào nhắc ai), `message_bookmarks` (ai lưu tin nào), `user_blocks` (ai chặn ai), `user_reports` (báo cáo vi phạm; chỉ lưu, chưa có màn hình quản trị), `refresh_tokens` (bản băm sha256 của refresh token). Khoá chính là UUID dạng chuỗi.

## Hợp đồng với frontend (đừng phá)

- Entity được trả **nguyên dạng** cho client (không còn `toJSON()` đổi tên field): id nằm ở `id`, cột trống là `null`, `senderId` luôn là chuỗi id, `sender` / `reads` / `participants` chỉ có khi truy vấn nạp kèm quan hệ. `unreadCount` do `ConversationsService` tính. Việc đổi sang dạng UI cần nằm ở frontend (`lib/chat-mappers.ts`).
- Cột `User.password` có `select: false` nên không bao giờ bị lấy ra, kể cả qua `participants` / `sender`. Giữ nguyên. Chỉ `UsersService.findByEmail` chọn lấy password (để đăng nhập); không trả kết quả đó thẳng cho client.
- Tên sự kiện socket phải khớp `SOCKET_EVENTS` trong `../realtime-chat/src/services/socket.service.ts`. Đổi một bên thì phải đổi cả bên kia.
- `GET /api/messages/conversation/:id?before=<messageId>&limit=30` trả `{ messages, hasMore }` (không phải mảng): `messages` xếp cũ -> mới, `hasMore` cho biết còn tin cũ hơn. Không có `before` thì lấy trang mới nhất. Mốc `before` đã bị xoá thì trả 404.
- Reaction: client emit `toggleReaction { messageId, emoji }` (thả, hoặc gỡ nếu đã thả), server phát `reactionUpdated { conversationId, messageId, reactions }` vào room cuộc trò chuyện với TOÀN BỘ reaction hiện có của tin đó (không phải phần thay đổi). Khi đọc tin, `reactions` là mảng dòng nguyên dạng `{ messageId, userId, emoji, createdAt }` giống `reads`.

- Đăng nhập / đăng ký / refresh / đổi mật khẩu đều trả `{ access_token, refresh_token, user }`. Access token sống 15 phút (`JWT_EXPIRES_IN`), refresh token là chuỗi ngẫu nhiên sống 30 ngày, **dùng một lần** (mỗi lần `POST /api/auth/refresh { refreshToken }` thu hồi token cũ và cấp cặp mới). `POST /api/auth/logout { refreshToken }` thu hồi token (không cần header). `PATCH /api/auth/password { currentPassword, newPassword }` cần token, thu hồi mọi refresh token cũ rồi trả cặp mới; sai mật khẩu hiện tại trả **400** (không phải 401, vì client coi 401 là phiên hết hạn). `refresh` và `password` có ThrottlerGuard (10 lần/phút/IP).
- Tệp: `POST /api/uploads` (multipart, field `file`, tối đa 10 MB, chỉ các đuôi trong `uploads.constants.ts`) trả `{ url, name, size, mimeType, isImage }` với `url = /api/uploads/<uuid>.<đuôi>`. `GET /api/uploads/<tên>?name=<tên gợi ý>` **không cần token** (để dùng trong `<img>`); ảnh hiển thị inline, tệp khác buộc tải về. Tin nhắn chỉ lưu đường dẫn đó: `type: 'image'` dùng `imageUrl`, `type: 'file'` dùng `fileUrl` + `fileName` + `fileSize`. `MessagesService.create` kiểm tra bằng `isUploadUrl` và **từ chối** ảnh base64 mới (tin cũ lưu base64 vẫn đọc được).
- Tin nhắn có thêm `fileUrl`, `fileName`, `fileSize`, `pinnedAt`, `pinnedById`, `editedAt` (null khi trống; `editedAt` chỉ đổi khi nội dung thật sự bị sửa). Ghim: socket `pinMessage { messageId, pinned }`, server phát lại `messageUpdated` (nguyên tin); `GET /api/messages/conversation/:id/pinned`. Tối đa 50 ghim mỗi đoạn chat.
- Trả lời tin: `sendMessage` nhận thêm `replyToId` (tuỳ chọn, phải là tin cùng đoạn chat, không thì lỗi). Tin trả về có `replyToId` (cột `reply_to_id`, KHÔNG có khoá ngoại) và `replyTo` (bản xem trước `{ id, senderId, type, content cắt 200 ký tự, fileName, sender: { id, name } }`, do `MessagesService.attachReplyTo` gắn; không phải cột). Tin gốc đã bị xoá thì `replyTo = null` còn `replyToId` vẫn giữ. Chỉ `findOne`, `findByConversation`, `findPinned` gắn `replyTo`; tìm kiếm và bookmark thì không.
- Thread: `sendMessage` nhận thêm `threadId` (id tin gốc, cùng đoạn chat, bản thân tin gốc không nằm trong thread: chỉ một cấp). Cột `messages.thread_id` null là tin ở khung chính; `findByConversation` chỉ trả tin khung chính. `GET /api/messages/:id/thread` trả mảng `[tin gốc, ...trả lời cũ -> mới]` (chưa phân trang). `thread: { replyCount, lastReplyAt, userIds } | null` không phải cột, do `attachThreads` gắn vào tin ở `findByConversation`, tin gốc của `findThread`, và `newMessage` của tin trả lời (tóm tắt của thread chứa nó). `messageDeleted` kèm `threadId` và `thread` mới. Xoá tin gốc thì xoá luôn mọi trả lời (`ON DELETE CASCADE`). Trả lời trong thread không đổi `lastMessage`, không `markAsUnread` được; ở channel chỉ tính chưa đọc cho người viết tin gốc, người đã trả lời hoặc người được mention (chat 1-1 thì luôn tính).
- Danh sách thread: `GET /api/messages/threads?before=` trả `{ threads, hasMore }` (mỗi trang 50, trả lời mới nhất trước; `before` = `lastReplyAt` của thread cuối trang trước): tin gốc rút gọn như kết quả tìm kiếm, kèm `thread`. Chỉ gồm thread mình viết tin gốc hoặc đã trả lời, trong đoạn chat mình còn là thành viên.
- Tìm kiếm: `GET /api/messages/search?q=&conversationId=&limit=&before=` trả `{ messages, hasMore }` (`before` = id tin cuối trang trước; mới nhất trước, chỉ trong đoạn chat của mình, không có `imageUrl`/`reads`/`reactions`, `sender` chỉ có `id`, `name`).
- Lưu tin: `GET /api/bookmarks` trả `{ bookmarks: [{ messageId, createdAt, message }] }`; `PUT` / `DELETE /api/bookmarks/:messageId`.
- Hồ sơ: `PATCH /api/users/:id { name?, avatar? }`. `avatar` phải là ảnh đã tải qua `/api/uploads` (chuỗi rỗng để gỡ), không nhận base64. `UsersService` báo qua `UserEvents`, gateway phát `userUpdated { userId, name, avatar, deleted }` cho mọi socket. Avatar base64 cũ được `moveBase64AvatarsToFiles` chuyển thành tệp lúc khởi động.
- Xoá tài khoản: `DELETE /api/auth/account { password }` (sai mật khẩu trả 400). Là **ẩn danh**, không xoá dòng `users`: rời mọi channel (từ chối nếu là admin duy nhất), xoá refresh token / bookmark / chặn, đổi tên thành "Deleted user", đổi email để đăng ký lại được, đặt `deletedAt`, ngắt socket. Tin nhắn vẫn còn. Truy vấn chọn người để mời / nhắn tin mới phải lọc `deletedAt: IsNull()`.
- Chưa đọc: client emit `markAsUnread { messageId }`, server xoá lượt đọc của người đó từ tin ấy trở đi và phát `messagesUnread { conversationId, userId, messageIds, mentionCount }` vào room `user:<id>` của cả hai người.
- Mention: chỉ ở channel. `MessagesService` tự dò `@Tên` thành viên trong nội dung (`messages/mentions.ts`, trừ người gửi và khối code) khi gửi và sửa tin; tin trả về có `mentions: [{ messageId, userId }]`, conversation có `unreadMentionCount`. Quy tắc khớp tên phải giống `lib/mentions.ts` bên frontend. Sửa tin để thêm mention không báo ngay cho người chưa mở đoạn chat.
- Chặn / báo cáo: `GET /api/moderation/blocks` (danh sách người đã chặn), `PUT` / `DELETE /api/moderation/blocks/:userId`, `POST /api/moderation/reports { userId, reason, details?, messageId? }` (tối đa 10 báo cáo/giờ/người). Hai người đã chặn nhau (bên nào chặn cũng vậy) thì `sendMessage` trả `{ status: 'error', message: 'Không thể gửi tin nhắn cho người này' }`.

- Gọi thoại / video (WebRTC, chỉ chat 1-1; server chỉ làm signaling, âm thanh / hình đi thẳng giữa hai trình duyệt): client emit `callInvite { conversationId, video }` (ack `{ status: 'ringing', callId }`; lỗi nếu không phải chat 1-1, bị chặn, người kia offline hoặc bận), server phát `incomingCall { callId, conversationId, video, caller: { id, name, avatar } }` vào room `user:<callee>`. Người nhận emit `callAccept { callId }` → server phát `callAccepted { callId }` tới ĐÚNG socket của người gọi và `callAnsweredElsewhere` tới các tab khác của người nhận. Sau đó hai bên trao `callSignal { callId, data }` (data là `{ type: 'offer' | 'answer', sdp }` hoặc `{ candidate }`; server chỉ chuyển tiếp tới đúng socket của người kia và từ chối tab không thuộc cuộc gọi). `callEnd { callId }` dùng chung cho huỷ / từ chối / cúp máy; server phát `callEnded { callId, reason }` (`cancelled | rejected | hangup | missed | disconnected`) vào room của CẢ HAI người. Đổ chuông quá 30 giây (`CALL_RING_TIMEOUT_MS`) → `missed`; socket của người đang gọi / nghe máy ngắt → `disconnected`.
- Channel: một `conversation` có `type = 'channel'`, thành viên nằm ở `participants` như chat 1-1. REST (đều cần token): `GET /api/conversations/channels` (danh sách channel công khai `{ id, name, description, memberCount, isMember }`), `POST /api/conversations/channels { name, description?, isPrivate? }`, `PATCH /api/conversations/:id { name?, description? }`, `POST /api/conversations/:id/join | leave`, `POST /api/conversations/:id/members { userIds }`, `DELETE /api/conversations/:id` (channel: chỉ admin). Vai trò channel chỉ có **admin** (bảng `channel_admins`) và member; người tạo channel mặc định là admin, mọi admin ngang quyền (`createdById` chỉ để ghi lại, không dùng để phân quyền). Conversation trả thêm `adminIds` (không phải cột). Admin được: sửa tên/mô tả, mời người vào channel riêng tư (channel công khai ai trong đó cũng mời được), gỡ thành viên `DELETE /api/conversations/:id/members/:userId` (kể cả admin khác), đặt / bỏ admin `PUT|DELETE /api/conversations/:id/admins/:userId`, xoá channel, xoá tin của người khác (`MessagesService.remove(..., asModerator)`). Admin cuối cùng không rời được, không bị hạ chức (phải chỉ định admin khác hoặc xoá channel). Lúc khởi động `backfillCreatorAdmins` cho người tạo của channel cũ làm admin. `#general` không có admin nên không ai quản trị được. Ghim tin: mọi thành viên. Sửa/xoá tin (socket lẫn REST) kiểm tra còn là thành viên. Tên được chuẩn hoá (bỏ `#`, chữ thường, khoảng trắng thành `-`). `#general` tự tạo lúc khởi động và người mới đăng ký tự vào; không rời, không đổi tên, không xoá được. Channel riêng tư: người ngoài nhận 404 như thể không tồn tại.
- Channel realtime: service không import `ChatGateway` mà báo qua `ConversationEvents`; gateway phát `conversationUpdated` (nguyên conversation, không có `unreadCount`) tới room `user:<id>` của mọi thành viên, và `conversationRemoved { conversationId }` tới người rời / bị gỡ / mọi thành viên khi channel bị xoá (kèm `socketsLeave` khỏi room đoạn chat). `sendMessage` chỉ kiểm tra chặn nhau ở chat 1-1.

## Những chỗ dễ sai

- `createOrGet` chỉ tìm chat 1-1 (`type = 'direct'`): nếu bỏ lọc này, hai người cùng ở một channel sẽ bị nhầm là đã có DM.
- "Seen" (`reads`) và đếm chưa đọc ở channel dùng chung cơ chế với chat 1-1, nên channel đông tin thì đếm bằng JavaScript sẽ chậm; xem mục đếm chưa đọc bên dưới.
- **Liên kết tệp upload là "liên kết bí mật".** Tên tệp là uuid ngẫu nhiên và `GET /api/uploads/:filename` không cần token, nên ai có liên kết là xem được. Muốn chặt hơn phải chuyển sang liên kết có chữ ký hết hạn. Đừng thêm đuôi html / svg / js vào danh sách cho phép: tệp được phát lại từ cùng domain với API. Tệp bị bỏ mồ côi (upload xong mà không gửi tin) của tin đã xoá, hoặc avatar cũ hiện chưa được dọn khỏi đĩa.
- **Refresh token chỉ lưu bản băm.** Dùng lại token đã thu hồi sau hơn `REFRESH_REUSE_GRACE_MS` (10 giây) thì thu hồi toàn bộ phiên của user (nghi bị đánh cắp); trong 10 giây đó chỉ từ chối, vì hai tab có thể cùng đổi một lúc. Đổi mật khẩu không làm access token cũ hết hiệu lực ngay (tối đa 15 phút).
- **Tìm kiếm dùng `LIKE '%từ khoá%'`** nên quét toàn bộ tin của các đoạn chat của người tìm (không dùng được index). Ổn khi dữ liệu nhỏ; lớn thì chuyển sang `FULLTEXT`. Collation `utf8mb4_unicode_ci` khiến tìm không phân biệt hoa/thường và dấu (tìm "an" ra cả "ăn").
- **Cuộc gọi chỉ nằm trong RAM của một tiến trình** (`CallsService`): chạy nhiều server thì hai người có thể rơi vào hai server khác nhau, phải chuyển sang Redis (cùng lý do với `PresenceService`). Cuộc gọi không lưu lịch sử vào tin nhắn. Chỉ có STUN ở phía client; muốn gọi ổn định qua NAT đối xứng cần thêm TURN (cấu hình ở frontend).
- Test `src/entities-metadata.spec.ts` dựng metadata của mọi entity không cần MySQL; thêm entity mới thì thêm vào danh sách ở đó.

- **Cột `message_reactions.emoji` phải giữ `collation: 'utf8mb4_bin'`.** Database dùng `utf8mb4_unicode_ci`, nơi nhiều emoji khác nhau so sánh là BẰNG nhau, khiến khoá chính báo trùng khi một người thả hai emoji khác nhau. Server cũng chỉ nhận đúng một emoji (`isValidReactionEmoji`) và tối đa 20 loại trên một tin. Bảng mới do `synchronize` tự tạo; nếu bảng đã có sẵn từ trước với collation khác thì phải sửa tay.
- **Giữ các dòng kiểm tra `isUUID` trong service.** Payload WebSocket không qua `ValidationPipe`. Nếu `id` là `undefined` thì TypeORM bỏ điều kiện `where` và trả về dòng đầu tiên của bảng.
- Cột `created_at` / `updated_at` là `datetime(3)`, nên phải đặt `default` và `onUpdate` là `CURRENT_TIMESTAMP(3)`. TypeORM mặc định dùng `(6)`, MySQL sẽ báo `Invalid default value`.
- `conversations.last_message_id` cố ý **không có khoá ngoại** để tránh vòng tròn với `messages` khi xoá dây chuyền.
- Các khoá ngoại khác đều `ON DELETE CASCADE`: xoá thẳng dòng user thì mất luôn tin nhắn của họ, nên luôn dùng `UsersService.anonymize`.
- Đếm tin chưa đọc và đánh dấu đã đọc đang lọc bằng JavaScript (`message.isReadBy`). Với hàng chục nghìn tin thì nên chuyển lại sang một câu SQL đếm.
- Mongo đã được gỡ hết. Đừng thêm lại `mongoose` hay `@nestjs/mongoose`.
