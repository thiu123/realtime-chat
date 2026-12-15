"use client";

import { MessageSquarePlus } from "lucide-react";

import { ChatHeader } from "./ChatHeader";
import { ContactsModal } from "./ContactsModal";
import { EmptyState } from "./EmptyState";
import { MessageInput } from "./MessageInput";
import { MessageList } from "./MessageList";
import { Button } from "@/components/ui/button";
import { useStartChat } from "@/hooks/useStartChat";
import { useChatStore } from "@/stores/chat.store";
import type { MessageType } from "@/types/api";

interface ChatPanelProps {
  /** Tên người đang gõ, undefined nghĩa là không ai đang gõ. */
  typingUser?: string;
  detailsOpen: boolean;
  onToggleDetails: () => void;
  onSendMessage: (
    content: string,
    type?: MessageType,
    imageUrl?: string,
  ) => void;
  onTypingChange: (isTyping: boolean) => void;
  onEditMessage: (messageId: string, content: string) => void;
  onDeleteMessage: (messageId: string) => void;
}

/** Cột giữa: tiêu đề + danh sách tin nhắn + khung soạn tin. */
export function ChatPanel({
  typingUser,
  detailsOpen,
  onToggleDetails,
  onSendMessage,
  onTypingChange,
  onEditMessage,
  onDeleteMessage,
}: ChatPanelProps) {
  const activeConversation = useChatStore((state) =>
    state.activeConversation(),
  );
  const startChat = useStartChat();

  if (!activeConversation) {
    return (
      <div className="flex h-full items-center justify-center bg-paper">
        <EmptyState
          icon={MessageSquarePlus}
          title="Pick a conversation"
          description="Choose someone from Direct messages, or start a new one."
          action={
            <ContactsModal
              onSelectUser={startChat}
              trigger={<Button>New message</Button>}
            />
          }
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper">
      <ChatHeader
        user={activeConversation.user}
        detailsOpen={detailsOpen}
        onToggleDetails={onToggleDetails}
      />

      <MessageList onEdit={onEditMessage} onDelete={onDeleteMessage} />

      <MessageInput
        recipientName={activeConversation.user.name}
        typingUser={typingUser}
        onSend={onSendMessage}
        onTypingChange={onTypingChange}
      />
    </div>
  );
}
