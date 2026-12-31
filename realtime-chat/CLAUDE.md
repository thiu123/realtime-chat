# CLAUDE.md — realtime-chat (frontend)

Giao diện app chat realtime, bố cục kiểu Slack, sẽ phát triển dần thành "Slack-like".
Next.js 16 (app router) + React 19 + Tailwind 4 + shadcn/Radix + zustand + axios + socket.io-client.
Backend nằm ở `../realtime-chat-backend` (NestJS, cổng 5000).

## Người dùng

Chủ dự án mới học backend. Trả lời bằng **tiếng Việt**. **Ít comment**: chỉ viết khi giải thích một "tại sao" mà đọc code không thể biết, tối đa một dòng tiếng Việt; không JSDoc nhắc lại tên hàm hay props (chủ dự án đã yêu cầu bớt comment).

## Lệnh

```bash
npm run dev      # cổng 3000
npm run build    # chạy trước khi báo xong
npm run lint
npx tsc --noEmit
```
Chưa có test tự động.

## Cấu hình

`.env.local` có `NEXT_PUBLIC_API_URL` (ví dụ `http://localhost:5000/api`) và `NEXT_PUBLIC_SOCKET_URL` (ví dụ `http://localhost:5000`, **không** có `/api`). Tuỳ chọn `NEXT_PUBLIC_ICE_SERVERS` (JSON, ví dụ `[{"urls":"stun:..."},{"urls":"turn:...","username":"..","credential":".."}]`): máy chủ STUN/TURN cho cuộc gọi, mặc định chỉ có STUN của Google. Không đọc hay in giá trị các file `.env*`.
Alias import: `@/*` trỏ tới `src/*`.

## Cấu trúc `src/`

- `app/` — route (`/`, `/login`, `/signup`), `layout.tsx`, `globals.css`, `tokens.css`, `base.css`
- `components/chat/` — toàn bộ giao diện chat, chia thư mục con theo khu vực màn hình:
  - `layout/` (`TopBar`, `CurrentUserMenu`, `ChatLoadingScreen`), `sidebar/` (`AppSidebar`, `ConversationItem`, `ChannelsMenu`, `MessageSearchResults`)
  - `conversation/` (`ChatPanel`, `ChatHeader`, `ChatNotice`), `messages/` (`MessageList`, `MessageRow`, `MessageActions`, `MessageEditor`, `ReactionBar`, `ReactionPicker`), `composer/` (`MessageInput`, `TypingIndicator`)
  - `attachments/` (thẻ/preview file và ảnh, `ImageLightbox`), `details/` (`UserDetailPanel`, `ChannelDetailPanel`, `DetailsPanelHeader`)
  - `dialogs/` (`ChatDialogs` và mọi hộp thoại/modal), `shared/` (khối dùng chung trong chat: `ChatAvatar`, `ChannelIcon`, `EmptyState`, `HighlightedText`, `SnippetListItem`, `EmojiPicker*`)
- `components/auth/` — các mảnh dùng chung cho trang đăng nhập và đăng ký
- `components/ui/` — nút, input, dialog, `form-error`... theo kiểu shadcn; dùng được ở mọi nơi. Thiếu component nào thì thêm bằng `npx shadcn add <tên>`
- `hooks/` — logic gắn với giao diện (`useChatSocket`, `useChatData`, `useChatActions`, `useChatParticipants`, `useRequireAuth`...). Thêm: `useMessageSearch` (tìm trong nội dung tin, debounce), `useJumpToMessage` (+ hàm `jumpToMessage`: mở đoạn chat, tải lùi tin cũ, cuộn, làm nổi bật), `useSavedActions` (`saveMessage`/`unsaveMessage`), `useModerationActions` (`blockUser`/`unblockUser`/`reportUser`), `useCallActions` (cuộc gọi, xem mục "Gọi thoại / video")
- `services/` — gọi API (`auth.service`, `chat.service`) và socket (`socket.service`)
- `stores/` — zustand: `auth.store` (user + token), `chat.store` (dữ liệu chat, kể cả "ai đang gõ", "tin đang sửa"), `draft.store` (bản nháp từng đoạn chat, gắn với `ownerId`), `ui.store` (panel/hộp thoại/lightbox nào đang mở), `theme.store`, `notification.store` (tuỳ chọn thông báo + đoạn chat đã tắt thông báo `mutedConversations`), `call.store` (cuộc gọi hiện tại + luồng âm thanh/hình của hai bên; không lưu localStorage)
  - Thêm `saved.store` (tin đã lưu "Save for later", mọi đoạn chat) và `moderation.store` (người mình đã chặn). `chat.store` giữ thêm `pinnedMessages` (tin ghim của đoạn chat đang mở), `jumpTarget`/`highlightedMessageId` (cuộn tới tin), `unreadHoldId` (xem "Hành vi cần giữ"). `ui.store` giữ cờ các hộp thoại mới (ghim, đã lưu, đã chặn, đổi mật khẩu, báo cáo) và `notice` (thông báo nhẹ đầu khung chat, gọi `showNotice(text)`).
  - Chỉ `auth`, `theme`, `notification`, `draft` được lưu vào localStorage (`persist`). `chat` và `ui` nằm trong RAM, tải lại trang là mất.
- `lib/` — `axios.ts` (interceptor tự làm mới token), `search.ts` (cắt đoạn quanh từ khoá, tô nổi), `files.ts` (kiểm tra file tải lên, `resolveFileUrl`, `formatFileSize`), `chat-mappers.ts` (đổi dữ liệu API sang kiểu của UI), `message-layout.ts` (nhóm tin theo ngày, gộp cụm, dấu Sent/Seen), `webrtc.ts` (cấu hình ICE, xin micro/camera, đổi lỗi thành câu dễ hiểu), `ringtone.ts` (chuông cuộc gọi đến), `format-message.tsx`, `files.ts`, `emojis.ts`, `errors.ts`, `utils.ts`
- `types/` — `api.ts` (hình dạng dữ liệu backend), `chat.ts` (kiểu của UI)

Quy ước:
- Component mới của chat đặt vào thư mục con đúng khu vực; không thả file thẳng vào `components/chat/`. Trong cùng thư mục import bằng `./Tên`, khác thư mục import bằng `@/components/chat/<thư-mục>/Tên`. Thư mục con chỉ phụ thuộc `shared/` và `ui/`, không đặt thứ chung vào thư mục của khu vực khác.
- Tên file component trùng tên component nó export (`ChatAvatar.tsx` export `ChatAvatar`); riêng `components/ui/` viết thường kiểu shadcn.
- Chiều phụ thuộc: `app` → `components` → `hooks` → `services` / `stores` → `lib` → `types`. `components/chat` và `components/auth` không import lẫn nhau; thứ dùng chung đặt ở `components/ui` hoặc `lib`.
- Kiểu dữ liệu dùng ở nhiều nơi đặt trong `types/`, không khai báo trong store hay service.

### Props: hạn chế tối đa (chủ dự án không muốn props hell)

- Component của tính năng (`components/chat/*`) **tự đọc store** phần nó cần, không nhận dữ liệu hay callback chuyền từ cha. `page.tsx`, `ChatPanel`, `ChatHeader`, `MessageList`, `MessageInput`, `AppSidebar`, `TopBar`, `UserDetailPanel`, `TypingIndicator`, `StatusDialog`, `ImageLightbox` đều không có props.
- Dòng trong danh sách chỉ nhận đúng một thứ cho biết nó là dòng nào: `MessageRow({ item })`, `ConversationItem({ conversation })`, `MessageActions/ReactionBar/MessageEditor({ message })`, `ReactionPicker({ messageId, children })`.
- Trạng thái mở/đóng (panel, hộp thoại, lightbox, danh sách chat trên màn hình nhỏ) nằm ở `ui.store`, không dùng `useState` ở cha rồi chuyền `open`/`onClose` xuống.
- Hành động không phụ thuộc state (`editMessage`, `deleteMessage`, `toggleReaction`) là hàm export thẳng từ `hooks/useChatActions.ts`, component import và gọi. Hành động cần đoạn chat đang mở (`sendMessage`, `setTyping`) lấy qua hook `useChatActions()`.
- "Mình" và "người kia" lấy bằng `useChatParticipants()`.
- Ngoại lệ: khối giao diện dùng chung, hiển thị dữ liệu khác nhau ở nhiều nơi, vẫn nhận props như thẻ HTML: `components/ui/*`, `ChatAvatar`, `EmptyState`, `EmojiPickerPanel`, `EmojiPickerButton`, `ImageAttachmentPreview`, `FileAttachmentPreview`, `FileTypeIcon`, `HighlightedText`, `SnippetListItem`, các ô form ở `components/auth/`. `FileAttachmentCard({ message })` và `MessageSearchResultItem({ result })` vẫn theo quy tắc "một thứ định danh dòng".
- Selector zustand phải trả về giá trị có sẵn trong state hoặc giá trị nguyên thuỷ (boolean, string). Trả về object/mảng MỚI mỗi lần (`state => ({ a, b })`, `.filter(...)`) sẽ làm component vẽ lại vô hạn.

## Gọi thoại / video (WebRTC)

- Chỉ chat 1-1 (nút Phone / Video ở `ChatHeader`, mờ đi nếu người kia offline, đã bị chặn hoặc mình đang trong cuộc gọi khác). Server chỉ chuyển tiếp tín hiệu qua socket; âm thanh / hình đi thẳng giữa hai trình duyệt.
- `hooks/useCallActions.ts` là nơi DUY NHẤT giữ `RTCPeerConnection` (biến module, vì chỉ có một cuộc gọi cùng lúc). Hàm export: `startCall(video)`, `acceptCall()`, `endCall()` (huỷ / từ chối / cúp), `toggleMic()`, `toggleCamera()`, `abandonCall()` và các `handle*` do `useChatSocket` gắn vào socket (`incomingCall`, `callAccepted`, `callSignal`, `callEnded`, `callAnsweredElsewhere`). Trạng thái hiển thị nằm ở `call.store`; `components/chat/call/CallOverlay` (gắn ở `app/page.tsx`, không props) vẽ cuộc gọi đến / đang gọi / đang nói chuyện.
- Luồng: người gọi xin micro/camera → `callInvite` → nhận `callId`. Người nhận bấm nghe → xin micro/camera, TẠO peer connection, rồi mới `callAccept`. Người gọi nhận `callAccepted` → tạo offer → `callSignal`; người nhận trả answer; hai bên trao ICE candidate (candidate tới trước khi có remote description thì xếp hàng `pendingCandidates`). `connectionState === "connected"` thì chuyển sang `active`, `failed` thì tự cúp.
- Biến `session` tăng mỗi lần bắt đầu / dọn cuộc gọi: mọi bước `await` (xin quyền, chờ ack) phải so với nó để biết mình đã bị huỷ giữa chừng, nếu không sẽ bật lại cuộc gọi đã cúp hoặc để rò micro/camera.
- Socket nối lại (`onConnect`) hoặc hook huỷ thì `abandonCall()`: server đã gỡ cuộc gọi khi socket cũ ngắt, giữ lại chỉ là cuộc gọi "ma".
- Cần HTTPS (hoặc localhost) mới xin được micro/camera. Chỉ có STUN thì người sau NAT đối xứng có thể không nối được: thêm TURN qua `NEXT_PUBLIC_ICE_SERVERS`.
- Hộp thoại cuộc gọi cố ý KHÔNG đưa focus vào nút nào: người dùng đang gõ dở mà bấm Enter thì không được vô tình nghe máy hoặc từ chối.
- Chưa có: gọi nhóm / trong channel, chia sẻ màn hình, lịch sử cuộc gọi trong khung chat, chuyển sang gọi thoại khi không có camera.

## Channel

- `Conversation` (types/chat.ts) có `type: "direct" | "channel"`, `name` (chat 1-1: tên người kia; channel: tên không có `#`), `members` (mọi thành viên, kể cả mình) và `user` (chỉ chat 1-1). Component cần "ai là người gửi" dùng `useChatParticipants().findMember(id)`; `other` chỉ có ở chat 1-1, `isChannel` để rẽ nhánh.
- Sidebar tách "Channels" (xếp theo tên) và "Direct messages". Menu "+" ở Channels (`ChannelsMenu`) mở `CreateChannelDialog` / `BrowseChannelsDialog`; "Add people" mở `AddMembersDialog`; cờ mở/đóng ở `ui.store`. Panel chi tiết tự đổi sang `ChannelDetailPanel` (sửa tên/mô tả, thành viên, rời, xoá) khi đang mở channel.
- Hành động channel là hàm export ở `hooks/useChannelActions.ts` (`createChannel`, `joinChannel`, `leaveChannel`, `deleteChannel`, `updateChannel`, `addChannelMembers`, `removeChannelMember`, `setChannelAdmin`, `transferChannelOwner`): gọi REST rồi `upsertConversation` / `removeConversation` vào `chat.store`; lỗi ném lên cho hộp thoại hiện. Socket `conversationUpdated` / `conversationRemoved` (useChatSocket) cũng đi qua hai hàm store này nên người khác thấy thay đổi ngay; `upsertConversation` giữ `unreadCount` đã có vì server không gửi.
- Vai trò channel chỉ có admin (`adminIds`, người tạo mặc định là admin, mọi admin ngang quyền) và member; `isChannelAdmin` ở `lib/channel-roles.ts`, `useChatParticipants()` trả `isChannelAdmin`. Admin mới thấy nút sửa channel, xoá channel, xoá tin của người khác, menu đặt/bỏ admin và gỡ thành viên; channel riêng tư thì chỉ admin thấy nút Add. Server vẫn là nơi kiểm tra quyền thật (admin cuối cùng không rời / bị hạ chức được).
- Channel không hiện dấu Sent/Seen. Tin của người đã rời channel hiện tên "Former member".
- Chỉ nhớ MỘT người đang gõ mỗi lúc (`chat.store.typing`), nên channel đông người gõ cùng lúc sẽ chỉ hiện người gõ gần nhất.

## Mention (@)

- Chỉ ở channel. Nội dung tin vẫn là chữ thường `@Tên`; server tự dò tên, client nhận `mentions: [{ userId }]` (`Message.mentionedUserIds`) và không gửi thêm gì. Quy tắc khớp tên ở `lib/mentions.ts` phải giống `messages/mentions.ts` bên backend.
- Gợi ý: `ui.store.mention` giữ đoạn `@...` đang gõ, `hooks/useMentions.ts` + `composer/MentionList`. Ô sửa tin chưa có gợi ý, chưa có `@channel`.
- `Conversation.unreadMentionCount` hiện badge `@N`; bị mention thì đoạn đã tắt thông báo VẪN kêu, báo và tính vào tiêu đề tab.

## Thread

- `chat.store` giữ `threadRootId`, `threadMessages` (tin gốc đứng đầu) tách khỏi `messages`; tin gốc có ở cả hai nên mọi thay đổi đi qua `patchMessages`. Mở bằng `openThread(rootId, targetId?)` ở `hooks/useThread.ts`; panel `thread/ThreadPanel` (gắn ở `app/page.tsx`) thay chỗ panel chi tiết.
- `MessageInput` nhận `threadId` tuỳ chọn; nháp và gợi ý mention tách theo `getDraftKey`. Kéo thả file vào panel thread thì đính kèm vào thread. Ô soạn thread không báo "đang gõ".
- Nút "Threads" ở sidebar mở `ThreadsDialog`: danh sách thread mình tham gia (`GET /messages/threads`), tải lại mỗi lần mở, còn nữa thì có nút "Load more", không giữ trong store.
- `isThreadReplyForMe` (`lib/chat-mappers.ts`) quyết định trả lời nào được báo / tính chưa đọc, phải giống `findAllByUserId` ở backend. Mở đoạn chat là đánh dấu đã đọc cả trả lời trong thread.
- `jumpToMessage(conversationId, messageId, threadId?)`: có `threadId` thì mở thread và làm nổi bật tin trong đó.

## Hợp đồng với backend (đừng phá)

- Dữ liệu API là entity nguyên dạng của backend: id ở `id`, cột trống là `null`, `senderId` là chuỗi id, người đã đọc nằm ở `reads: [{ userId }]`. Việc đổi sang kiểu của UI (`readBy`, bỏ `null`...) nằm trong `lib/chat-mappers.ts`.
- Token lưu trong localStorage khoá `auth-store` (zustand persist): `accessToken` (sống 15 phút) và `refreshToken` (30 ngày, dùng MỘT lần rồi bị xoay). `lib/axios.ts` đọc từ localStorage (không đọc từ RAM, vì tab khác có thể vừa xoay token) để gắn header `Authorization`.
  - Gặp 401 (trừ `/auth/login|signup|refresh|logout`): gọi `POST /auth/refresh` MỘT lần dùng chung (single-flight), lưu cặp mới rồi gửi lại request gốc đúng một lần. Nếu localStorage đã có token khác token request gửi đi (tab khác vừa làm mới) thì dùng luôn. Refresh bị 401: nếu refreshToken trong localStorage đã khác cái vừa dùng thì lấy cặp đó, không thì xoá phiên và về `/login`. Mất mạng/429/5xx khi refresh thì GIỮ phiên, chỉ request đó thất bại.
  - `lib` không được import store, nên `stores/auth.store.ts` tự đăng ký "cầu nối" (`registerSessionBridge`) lúc nạp. Store cũng nghe sự kiện `storage` để đọc lại khi tab khác đổi `auth-store`.
  - Socket: `chatSocket.connect(getToken)` nhận HÀM lấy token (Socket.IO gọi lại mỗi lần bắt tay nên luôn có token mới). `useChatSocket` chỉ phụ thuộc "có token hay không", không phụ thuộc giá trị token, kẻo mỗi lần làm mới lại đóng/mở socket. Bị từ chối lúc bắt tay thì làm mới token và `reconnect()` đúng MỘT lần (`triedRefresh`, reset khi `connect` được), lần hai vẫn bị từ chối thì `clearAuth`.
  - `PATCH /auth/password` trả cặp token mới: phải `setTokens` (server đã thu hồi mọi refresh token cũ). Đăng xuất gọi `POST /auth/logout` (không chờ, lỗi cũng bỏ qua) rồi xoá store.
- Tên sự kiện socket nằm trong `SOCKET_EVENTS` (`services/socket.service.ts`) và phải khớp `@SubscribeMessage` / `emit` ở `chat.gateway.ts` bên backend. Đổi một bên thì đổi cả bên kia.
- Lịch sử tin nhắn được tải theo trang (`getMessages` trả `{ messages, hasMore }`, `MESSAGE_PAGE_SIZE = 30`). Trang mới nhất do `useChatData` tải, các trang cũ hơn do `useOlderMessages` tải khi cuộn lên đầu, dùng id tin cũ nhất đang hiện làm mốc `before`.
- Reaction: `reactions` của tin là mảng dòng `{ userId, emoji, createdAt }`; `chat-mappers.groupReactions` gom theo emoji cho UI (`Message.reactions`). Bấm chỉ emit `toggleReaction`, KHÔNG sửa store ngay: giao diện đổi khi nhận `reactionUpdated` (server gửi cả cho người vừa bấm).
- Upload: `POST /uploads` (multipart, field `file`, tối đa 10 MB, đuôi png/jpg/jpeg/gif/webp/pdf/doc(x)/xls(x)/ppt(x)/txt/csv/zip; giới hạn lặp ở `lib/files.ts`) trả `{ url, name, size, mimeType, isImage }`. Ảnh và file đều được tải lên NGAY khi chọn (`MessageInput`), rồi `sendMessage` chỉ kèm đường dẫn: ảnh `type:"image"` + `imageUrl`, file `type:"file"` + `fileUrl/fileName/fileSize`. Backend từ chối base64 mới. Tin ảnh cũ base64 vẫn hiển thị. `chat-mappers.toUIMessage` đã đổi "/api/uploads/..." thành URL đầy đủ bằng `resolveFileUrl` (nối origin của API), nên UI dùng thẳng `imageUrl`/`fileUrl`. `axios` mặc định gửi JSON: `uploadFile` phải đặt `Content-Type: multipart/form-data` cho riêng lời gọi đó, không thì FormData bị biến thành JSON. Link tải file thêm `?name=<tên gốc>` vì thuộc tính `download` bị bỏ qua khi khác origin. `GET /api/uploads/<tên>` không cần token.
- Trả lời tin: `chat.store.replyingTo` là tin đang được trả lời (tự xoá khi đổi đoạn chat). `MessageActions` có nút Reply, `MessageInput` hiện thanh "Replying to ..." (Esc để huỷ) và gửi `replyToId` qua `sendMessage(content, type, { replyToId })`; gửi lỗi thì trả lại thanh trả lời. `Message.replyTo` là `MessageSnippet` do server gắn kèm (không có khi tin gốc đã xoá, `replyToId` vẫn còn); `ReplyQuote` vẽ khung trích dẫn, bấm vào thì `jumpToMessage`. Tin trả lời luôn mở cụm mới (không gộp `compact`). Bản trích dẫn của tin đã tải không tự cập nhật khi tin gốc bị sửa, chỉ khi bị xoá (`removeMessage`).
- Gửi tin (`chatSocket.sendMessage`) CHỜ ack: server từ chối (đã chặn nhau, file sai...) thì Promise reject kèm câu của server; `MessageInput` trả chữ/file về ô soạn và hiện lỗi. Ack `{ status:"error", message }` của mọi sự kiện đi qua `ChatSocket.request`.
- Tìm kiếm: `GET /messages/search?q=&conversationId=&limit=&before=` -> `{ messages, hasMore }` (còn nữa thì có nút "Load more"; có `sender:{id,name}`, không có `imageUrl/reads/reactions`). `q` 1..100 ký tự (`normalizeSearchKeyword`). Ô tìm ở TopBar vừa lọc tên đoạn chat (sidebar), vừa tìm nội dung (mục "Messages", `MessageSearchResults`).
- Ghim: socket `pinMessage { messageId, pinned }`; server phát `messageUpdated` (có `pinnedAt`), nên `useChatSocket` gọi `applyMessageUpdate` (cập nhật cả nội dung lẫn ghim). Danh sách ghim tải bằng `GET /messages/conversation/:id/pinned` khi mở đoạn chat (`useChatData`), tối đa 50 ghim/đoạn.
- Đã lưu: `GET/PUT/DELETE /bookmarks[/:messageId]`, riêng tư từng người, tải một lần khi vào trang (`useChatData`). `messageUpdated` cập nhật dòng xem trước, `messageDeleted` xoá khỏi danh sách.
- Chưa đọc: socket `markAsUnread { messageId }` (tin của người kia); server phát `messagesUnread { conversationId, userId, messageIds }` tới mọi tab của cả hai. Client bỏ `userId` khỏi `readBy` (dấu Seen về Sent); nếu là mình thì cộng `unreadCount`.
- Chặn/báo cáo: `GET /moderation/blocks`, `PUT/DELETE /moderation/blocks/:userId`, `POST /moderation/reports { userId, reason, details?, messageId? }` (`reason`: spam|harassment|inappropriate|other). Chặn là HAI CHIỀU: gửi tin cho người đã chặn mình/mình đã chặn bị ack lỗi.
- Server tự gửi `presence:list` mỗi lần socket kết nối (kể cả nối lại), client không cần hỏi.
- Mọi REST (trừ đăng nhập/đăng ký) cần token. Không gửi `userId` của mình lên server: `getConversations()` không có tham số, `createOrGetConversation(participantId)` chỉ gửi người kia. Server lấy danh tính từ token.

## Hành vi cần giữ

- Bản nháp: `MessageInput` đọc/ghi `draft.store` theo `activeConversationId` (tách khỏi `chat.store` để không ghi localStorage mỗi khi có tin đến; xoá khi đăng xuất hoặc khi người khác đăng nhập, các tab tự đồng bộ); sidebar hiện icon bút chì cho đoạn chat có bản nháp. `ChatPanel` gắn `key={activeConversationId}` cho `MessageInput` để ảnh đính kèm không bị mang sang đoạn chat khác.
- Đính kèm: chọn file, dán (Ctrl+V) hoặc kéo thả vào bất cứ đâu trong cửa sổ (`useFileDrop`), đều đi qua `attachFiles` trong `MessageInput`; mỗi tin một file.
- Nhãn "(edited)" dựa vào `editedAt` của server, không dùng `updatedAt` (ghim tin cũng làm nó đổi).
- Phím tắt: Ctrl/⌘+K vào ô tìm kiếm (`TopBar`); ↑ ở ô soạn tin TRỐNG mở sửa tin chữ gần nhất của mình; sửa xong/huỷ thì focus quay về ô soạn tin.
- "Mark unread": `chat.store.unreadHoldId` giữ đoạn chat vừa bị đánh dấu chưa đọc. Trong lúc giữ, `useChatSocket` KHÔNG tự `markAsRead` khi tab/cửa sổ được focus lại, và bấm lại đúng đoạn chat đang mở không xoá số chưa đọc. Hết giữ khi đổi sang đoạn chat khác (rồi quay lại thì `useChatData` đánh dấu đã đọc như thường) hoặc khi có tin mới đến lúc đang xem (đánh dấu đã đọc cả đoạn, kể cả các tin vừa đánh dấu chưa đọc).
- Cuộn tới tin (`jumpToMessage`): chỉ ghi `jumpTarget` rồi đổi đoạn chat; `useJumpToMessage` (gắn ở `MessageList`, một nơi duy nhất) đợi tải xong, tải lùi tối đa 10 trang cũ để tìm, rồi `highlightedMessageId` làm nổi bật ~2,5 giây và cuộn tới `#message-<id>`. Không thấy thì báo `showNotice`. Dùng chung cho kết quả tìm kiếm, tin ghim, tin đã lưu.
- Đã chặn người kia: `MessageInput` thay ô soạn bằng thanh "You blocked …" kèm nút Unblock. Chặn/bỏ chặn/báo cáo nằm ở `UserDetailPanel` (mục "Privacy and safety"); "Report message" ở menu "More" của tin; "Blocked users" và "Change password" ở `CurrentUserMenu`.
- Hồ sơ: "Edit profile" ở `CurrentUserMenu` mở `ProfileDialog` (tên, ảnh, lối vào `DeleteAccountDialog`); hành động ở `hooks/useProfileActions.ts`. Ảnh được `shrinkAvatar` cắt vuông 256px rồi tải qua `/uploads`; `avatar` trong store là đường dẫn thô, `ChatAvatar` tự gọi `resolveFileUrl`. Người khác thấy ngay qua `userUpdated`. `User.deleted`: ô soạn thay bằng thông báo, ẩn mục chặn / báo cáo.
- Đăng xuất và xoá tài khoản đều dọn phiên bằng `useEndSession`; thêm store mới chứa dữ liệu người dùng thì reset ở đó.
- Các hộp thoại dùng chung (ghim, đã lưu, đã chặn, đổi mật khẩu, báo cáo) gắn một lần trong `ChatDialogs` (ở `app/page.tsx`), cờ mở/đóng ở `ui.store`. `ReportDialog` dùng `reportOpen` tách khỏi `reportTarget` để nội dung không trống đi giữa hiệu ứng đóng.
- Tắt thông báo một đoạn chat: không âm thanh, không thông báo, không tính vào tiêu đề tab và badge Unreads (trừ khi mình được mention); vẫn đếm chưa đọc (badge mờ ở dòng đó).
- Backend dùng MySQL, id là UUID dạng chuỗi.

## Thiết kế (theme Coral, từ Hallmark)

- Chế độ tối: class `dark` trên `<html>` (do `ThemeSync` + `THEME_INIT_SCRIPT` trong `lib/theme.ts` đặt; lựa chọn lưu ở `theme.store`). Màu của nó **chỉ** là giá trị token được ghi đè trong `src/app/dark.css`. Thêm token màu mới ở `tokens.css`/`globals.css` thì phải thêm cả giá trị tối ở `dark.css`. Cặp màu `bg-board text-board-type` + `hover:bg-ink-2` sẽ hỏng ở chế độ tối (ink-2 thành màu sáng); nút đảo màu dùng `bg-primary text-primary-foreground`.
- Thông báo tin mới (`lib/notifications.ts`, tuỳ chọn ở `notification.store`): tab ẩn hoặc cửa sổ không focus thì tin đến vẫn tính là CHƯA ĐỌC kể cả ở đoạn chat đang mở; `useChatSocket` đánh dấu đã đọc khi người dùng quay lại. `useUnreadTitle` hiện tổng chưa đọc lên tiêu đề tab.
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
