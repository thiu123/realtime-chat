"use client";

import { UserX } from "lucide-react";
import { useState } from "react";

import { ChatAvatar } from "./ChatAvatar";
import { EmptyState } from "./EmptyState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { unblockUser } from "@/hooks/useModerationActions";
import { getErrorMessage } from "@/lib/errors";
import { useModerationStore } from "@/stores/moderation.store";
import { useUiStore } from "@/stores/ui.store";

/** Danh sách người mình đã chặn, kèm nút bỏ chặn. Mở từ menu tài khoản. */
export function BlockedUsersDialog() {
  const open = useUiStore((state) => state.blockedDialogOpen);
  const setOpen = useUiStore((state) => state.setBlockedDialogOpen);
  const showNotice = useUiStore((state) => state.showNotice);
  const blockedUsers = useModerationStore((state) => state.blockedUsers);

  // Id người đang được bỏ chặn, để khoá nút của đúng dòng đó.
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleUnblock = async (userId: string) => {
    setBusyId(userId);
    try {
      await unblockUser(userId);
    } catch (caught) {
      showNotice(getErrorMessage(caught, "Couldn’t unblock this person. Try again."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Blocked users</DialogTitle>
          <DialogDescription>
            People you block can’t message you, and you can’t message them.
          </DialogDescription>
        </DialogHeader>

        {blockedUsers.length === 0 ? (
          <EmptyState
            icon={UserX}
            title="You haven’t blocked anyone"
            description="You can block someone from the Details panel of a conversation."
          />
        ) : (
          <ul className="max-h-[60vh] space-y-1 overflow-y-auto">
            {blockedUsers.map((user) => (
              <li key={user.id} className="flex items-center gap-3 rounded-input px-2 py-2">
                <ChatAvatar
                  src={user.avatar}
                  alt={user.name}
                  size="md"
                  surface="cotton"
                />
                <span className="min-w-0 flex-1 truncate font-medium text-ink">
                  {user.name}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyId === user.id}
                  onClick={() => void handleUnblock(user.id)}
                >
                  Unblock
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
