"use client";

import { Search, Users } from "lucide-react";
import { useMemo, useState } from "react";

import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
import { EmptyState } from "@/components/chat/shared/EmptyState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { addChannelMembers } from "@/hooks/useChannelActions";
import { getErrorMessage } from "@/lib/errors";
import { useChatStore } from "@/stores/chat.store";
import { useUiStore } from "@/stores/ui.store";

// Tách riêng vì Radix chỉ gắn nội dung khi mở: mỗi lần mở lại ô tìm kiếm tự trống.
function PeoplePicker() {
  const conversation = useChatStore((state) => state.activeConversation());
  const users = useChatStore((state) => state.users);

  const [keyword, setKeyword] = useState("");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const candidates = useMemo(() => {
    const memberIds = new Set(conversation?.members.map((member) => member.id));
    const normalized = keyword.trim().toLowerCase();

    return users.filter(
      (user) =>
        !memberIds.has(user.id) &&
        (!normalized ||
          user.name.toLowerCase().includes(normalized) ||
          user.email.toLowerCase().includes(normalized)),
    );
  }, [users, conversation, keyword]);

  if (!conversation) return null;

  const handleAdd = async (userId: string) => {
    setBusyId(userId);
    setError("");

    try {
      await addChannelMembers(conversation.id, [userId]);
    } catch (caught) {
      setError(getErrorMessage(caught, "Couldn’t add this person. Try again."));
    } finally {
      setBusyId("");
    }
  };

  return (
    <>
      <div className="px-5 pb-3">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          />
          <Input
            autoFocus
            autoComplete="off"
            aria-label="Search people"
            placeholder="Search by name or email"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {error && (
        <div className="px-5 pb-3">
          <FormError message={error} />
        </div>
      )}

      <div className="max-h-80 min-h-48 overflow-y-auto border-t border-rule p-2">
        {candidates.length === 0 ? (
          <EmptyState
            icon={Users}
            title={keyword.trim() ? "No match" : "Everyone is already here"}
            description={
              keyword.trim()
                ? `Nobody matches “${keyword.trim()}”.`
                : "There’s no one left to add."
            }
          />
        ) : (
          <ul className="flex flex-col">
            {candidates.map((user) => (
              <li
                key={user.id}
                className="flex min-h-11 items-center gap-3 rounded-md px-3 py-2"
              >
                <ChatAvatar
                  src={user.avatar ?? undefined}
                  alt={user.name}
                  size="md"
                  online={user.online}
                  surface="cotton"
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{user.name}</p>
                  <p className="truncate text-xs text-muted">{user.email}</p>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  disabled={busyId === user.id}
                  onClick={() => void handleAdd(user.id)}
                >
                  Add
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export function AddMembersDialog() {
  const open = useUiStore((state) => state.addMembersOpen);
  const setOpen = useUiStore((state) => state.setAddMembersOpen);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="gap-1 p-5 pb-3">
          <DialogTitle className="text-xl text-ink">Add people</DialogTitle>
          <DialogDescription>
            They’ll see the whole history of this channel.
          </DialogDescription>
        </DialogHeader>

        <PeoplePicker />
      </DialogContent>
    </Dialog>
  );
}
