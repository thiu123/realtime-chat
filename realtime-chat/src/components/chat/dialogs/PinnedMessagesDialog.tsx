"use client";

import { Pin } from "lucide-react";

import { EmptyState } from "@/components/chat/shared/EmptyState";
import { SnippetListItem } from "@/components/chat/shared/SnippetListItem";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { pinMessage } from "@/hooks/useChatActions";
import { jumpToMessage } from "@/hooks/useJumpToMessage";
import { getErrorMessage } from "@/lib/errors";
import { useChatStore } from "@/stores/chat.store";
import { useUiStore } from "@/stores/ui.store";

export function PinnedMessagesDialog() {
  const open = useUiStore((state) => state.pinnedDialogOpen);
  const setOpen = useUiStore((state) => state.setPinnedDialogOpen);
  const showNotice = useUiStore((state) => state.showNotice);
  const pinned = useChatStore((state) => state.pinnedMessages);

  const handleUnpin = async (messageId: string) => {
    try {
      await pinMessage(messageId, false);
    } catch (caught) {
      showNotice(getErrorMessage(caught, "Couldn’t unpin that message. Try again."));
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Pinned messages</DialogTitle>
          <DialogDescription>
            Messages anyone in this conversation has pinned, newest first.
          </DialogDescription>
        </DialogHeader>

        {pinned.length === 0 ? (
          <EmptyState
            icon={Pin}
            title="Nothing pinned yet"
            description="Open a message’s More menu and choose Pin message to keep it here."
          />
        ) : (
          <ul className="max-h-[60vh] space-y-2 overflow-y-auto">
            {pinned.map((snippet) => (
              <SnippetListItem
                key={snippet.id}
                snippet={snippet}
                onOpen={() => {
                  setOpen(false);
                  jumpToMessage(
                    snippet.conversationId,
                    snippet.id,
                    snippet.threadId,
                  );
                }}
                removeLabel="Unpin"
                onRemove={() => void handleUnpin(snippet.id)}
              />
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
