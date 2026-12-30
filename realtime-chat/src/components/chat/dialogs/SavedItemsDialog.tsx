"use client";

import { Bookmark } from "lucide-react";

import { EmptyState } from "@/components/chat/shared/EmptyState";
import { SnippetListItem } from "@/components/chat/shared/SnippetListItem";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { jumpToMessage } from "@/hooks/useJumpToMessage";
import { unsaveMessage } from "@/hooks/useSavedActions";
import { getErrorMessage } from "@/lib/errors";
import { useChatStore } from "@/stores/chat.store";
import { useSavedStore } from "@/stores/saved.store";
import { useUiStore } from "@/stores/ui.store";

export function SavedItemsDialog() {
  const open = useUiStore((state) => state.savedDialogOpen);
  const setOpen = useUiStore((state) => state.setSavedDialogOpen);
  const showNotice = useUiStore((state) => state.showNotice);
  const items = useSavedStore((state) => state.items);
  const conversations = useChatStore((state) => state.conversations);

  const handleRemove = async (messageId: string) => {
    try {
      await unsaveMessage(messageId);
    } catch (caught) {
      showNotice(getErrorMessage(caught, "Couldn’t remove that item. Try again."));
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Saved items</DialogTitle>
          <DialogDescription>
            Messages you saved for later. Only you can see this list.
          </DialogDescription>
        </DialogHeader>

        {items.length === 0 ? (
          <EmptyState
            icon={Bookmark}
            title="Nothing saved yet"
            description="Open a message’s More menu and choose Save for later."
          />
        ) : (
          <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
            {items.map(({ messageId, message }) => {
              const source = conversations.find(
                (conversation) => conversation.id === message.conversationId,
              );
              const subtitle = !source
                ? undefined
                : source.type === "channel"
                  ? `Message in #${source.name}`
                  : `Direct message with ${source.name}`;

              return (
                <SnippetListItem
                  key={messageId}
                  snippet={message}
                  subtitle={subtitle}
                  onOpen={() => {
                    setOpen(false);
                    jumpToMessage(
                      message.conversationId,
                      messageId,
                      message.threadId,
                    );
                  }}
                  removeLabel="Remove"
                  onRemove={() => void handleRemove(messageId)}
                />
              );
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
