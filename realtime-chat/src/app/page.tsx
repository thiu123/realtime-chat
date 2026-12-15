"use client";

import { useState } from "react";

import { AppSidebar } from "@/components/chat/AppSidebar";
import { ChatLoadingScreen } from "@/components/chat/ChatLoadingScreen";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { TopBar } from "@/components/chat/TopBar";
import { UserDetailPanel } from "@/components/chat/UserDetailPanel";
import { useChatActions } from "@/hooks/useChatActions";
import { useChatData } from "@/hooks/useChatData";
import { useChatSocket } from "@/hooks/useChatSocket";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";

/**
 * Màn hình chat chính, bố cục kiểu Slack:
 * thanh trên cùng (tìm kiếm) | sidebar tối | khung chat | panel thông tin (tuỳ chọn).
 *
 * Dưới 64rem chỉ hiện một cột: danh sách chat hoặc khung chat, bấm nút menu để quay lại danh sách.
 *
 * Toàn bộ phần "chạy ngầm" được tách ra hook để file này chỉ còn phần bố cục:
 * - useRequireAuth : chưa đăng nhập thì đá về /login
 * - useChatSocket  : kết nối realtime, đổ sự kiện vào store
 * - useChatData    : gọi REST API nạp dữ liệu vào store
 * - useChatActions : các hành động gửi lên server (gửi/sửa/xoá tin, đang gõ)
 */
export default function ChatPage() {
  const { user } = useRequireAuth();

  // Gọi useChatSocket trước useChatData để socket sẵn sàng khi cần emit.
  const { typingUser } = useChatSocket();
  useChatData();
  const { sendMessage, editMessage, deleteMessage, setTyping } =
    useChatActions();

  const loading = useChatStore((state) => state.loading);
  const activeConversation = useChatStore((state) =>
    state.activeConversation(),
  );

  const [mobileListOpen, setMobileListOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  if (!user) return null;
  if (loading) return <ChatLoadingScreen />;

  // Trên màn hình nhỏ: chưa chọn chat hoặc đang mở menu thì hiện danh sách, ngược lại hiện khung chat.
  const showListOnSmall = mobileListOpen || !activeConversation;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-board">
      <TopBar
        onMenuClick={() => setMobileListOpen((open) => !open)}
        onSearchFocus={() => setMobileListOpen(true)}
      />

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "w-full shrink-0 lg:block lg:w-72",
            showListOnSmall ? "block" : "hidden",
          )}
        >
          <AppSidebar onConversationOpen={() => setMobileListOpen(false)} />
        </aside>

        <div
          className={cn(
            "min-w-0 flex-1 overflow-hidden bg-paper lg:flex lg:rounded-tl-xl",
            showListOnSmall ? "hidden" : "flex",
          )}
        >
          <main id="messages" className="min-w-0 flex-1">
            <ChatPanel
              typingUser={typingUser}
              detailsOpen={detailsOpen && Boolean(activeConversation)}
              onToggleDetails={() => setDetailsOpen((open) => !open)}
              onSendMessage={sendMessage}
              onTypingChange={setTyping}
              onEditMessage={editMessage}
              onDeleteMessage={deleteMessage}
            />
          </main>

          {activeConversation && detailsOpen && (
            <aside
              aria-label="Conversation details"
              className="fixed inset-y-0 right-0 z-[var(--z-modal)] w-80 max-w-full border-l border-rule shadow-[var(--cast-stock-lift)] lg:static lg:z-auto lg:shrink-0 lg:shadow-none"
            >
              <UserDetailPanel
                user={activeConversation.user}
                onClose={() => setDetailsOpen(false)}
              />
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
