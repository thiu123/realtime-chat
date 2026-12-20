"use client";

import { MessageSquarePlus } from "lucide-react";

import { ChatHeader } from "./ChatHeader";
import { ChatNotice } from "./ChatNotice";
import { ContactsModal } from "./ContactsModal";
import { EmptyState } from "./EmptyState";
import { MessageInput } from "./MessageInput";
import { MessageList } from "./MessageList";
import { Button } from "@/components/ui/button";
import { useChatStore } from "@/stores/chat.store";

export function ChatPanel() {
  const hasActiveConversation = useChatStore((state) =>
    Boolean(state.activeConversation()),
  );
  const activeConversationId = useChatStore(
    (state) => state.activeConversationId,
  );

  if (!hasActiveConversation) {
    return (
      <div className="flex h-full items-center justify-center bg-paper">
        <EmptyState
          icon={MessageSquarePlus}
          title="Pick a conversation"
          description="Choose a channel or someone from Direct messages, or start a new one."
          action={
            <ContactsModal>
              <Button>New message</Button>
            </ContactsModal>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper">
      <ChatHeader />
      <ChatNotice />
      <MessageList />
      {/* `key` tạo lại ô soạn tin khi đổi đoạn chat, để ảnh đính kèm không bị gửi nhầm sang đoạn khác. */}
      <MessageInput key={activeConversationId} />
    </div>
  );
}
