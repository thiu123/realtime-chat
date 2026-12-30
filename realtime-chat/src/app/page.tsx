"use client";

import { CallOverlay } from "@/components/chat/call/CallOverlay";
import { AppSidebar } from "@/components/chat/sidebar/AppSidebar";
import { ChatDialogs } from "@/components/chat/dialogs/ChatDialogs";
import { ChatLoadingScreen } from "@/components/chat/layout/ChatLoadingScreen";
import { ChatPanel } from "@/components/chat/conversation/ChatPanel";
import { ImageLightbox } from "@/components/chat/attachments/ImageLightbox";
import { TopBar } from "@/components/chat/layout/TopBar";
import { ThreadPanel } from "@/components/chat/thread/ThreadPanel";
import { UserDetailPanel } from "@/components/chat/details/UserDetailPanel";
import { useChatData } from "@/hooks/useChatData";
import { useChatSocket } from "@/hooks/useChatSocket";
import { THREAD_PANEL_ID } from "@/hooks/useFileDrop";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import { useUnreadTitle } from "@/hooks/useUnreadTitle";
import { cn } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import { useUiStore } from "@/stores/ui.store";

export default function ChatPage() {
  const { user } = useRequireAuth();

  // useChatSocket trước useChatData để socket sẵn sàng khi cần emit.
  useChatSocket();
  useChatData();
  useUnreadTitle();

  const loading = useChatStore((state) => state.loading);
  const hasActiveConversation = useChatStore((state) =>
    Boolean(state.activeConversation()),
  );
  const threadRootId = useChatStore((state) => state.threadRootId);
  const mobileListOpen = useUiStore((state) => state.mobileListOpen);
  const detailsOpen = useUiStore((state) => state.detailsOpen);

  if (!user) return null;
  if (loading) return <ChatLoadingScreen />;

  const showListOnSmall = mobileListOpen || !hasActiveConversation;

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-board">
      <TopBar />

      <div className="flex min-h-0 flex-1">
        <aside
          className={cn(
            "w-full shrink-0 lg:block lg:w-72",
            showListOnSmall ? "block" : "hidden",
          )}
        >
          <AppSidebar />
        </aside>

        <div
          className={cn(
            "min-w-0 flex-1 overflow-hidden bg-paper lg:flex lg:rounded-tl-xl",
            showListOnSmall ? "hidden" : "flex",
          )}
        >
          <main id="messages" className="min-w-0 flex-1">
            <ChatPanel />
          </main>

          {threadRootId && (
            <aside
              id={THREAD_PANEL_ID}
              aria-label="Thread"
              className="fixed inset-y-0 right-0 z-[var(--z-modal)] w-full border-l border-rule shadow-[var(--cast-stock-lift)] sm:w-96 lg:static lg:z-auto lg:shrink-0 lg:shadow-none"
            >
              <ThreadPanel key={threadRootId} />
            </aside>
          )}

          {hasActiveConversation && detailsOpen && !threadRootId && (
            <aside
              aria-label="Conversation details"
              className="fixed inset-y-0 right-0 z-[var(--z-modal)] w-80 max-w-full border-l border-rule shadow-[var(--cast-stock-lift)] lg:static lg:z-auto lg:shrink-0 lg:shadow-none"
            >
              <UserDetailPanel />
            </aside>
          )}
        </div>
      </div>

      <ImageLightbox />
      <ChatDialogs />
      <CallOverlay />
    </div>
  );
}
