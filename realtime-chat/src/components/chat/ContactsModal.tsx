"use client";

import { Plus, Search, Users } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

import { ChatAvatar } from "./ChatAvatar";
import { EmptyState } from "./EmptyState";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useChatStore } from "@/stores/chat.store";

interface ContactsModalProps {
  /** Gọi khi chọn một người để bắt đầu trò chuyện. */
  onSelectUser: (userId: string) => void;
  /** Nút mở hộp thoại. Bỏ trống thì dùng nút "+" nhỏ ở tiêu đề mục Direct messages. */
  trigger?: ReactNode;
}

/** Hộp thoại chọn người để nhắn tin mới. */
export function ContactsModal({ onSelectUser, trigger }: ContactsModalProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const users = useChatStore((state) => state.users);

  // Mỗi lần mở lại thì xoá ô tìm kiếm cũ.
  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (open) setKeyword("");
  };

  const filteredUsers = useMemo(() => {
    const normalized = keyword.trim().toLowerCase();
    if (!normalized) return users;

    return users.filter(
      (user) =>
        user.name.toLowerCase().includes(normalized) ||
        user.email.toLowerCase().includes(normalized),
    );
  }, [users, keyword]);

  const handleSelect = (userId: string) => {
    onSelectUser(userId);
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <button
            type="button"
            title="New message"
            aria-label="New message"
            className="flex size-6 cursor-pointer items-center justify-center rounded-md text-board-muted transition-colors duration-[var(--dur-micro)] hover:bg-board-2 hover:text-board-type focus-visible:outline-2 focus-visible:outline-accent [@media(pointer:coarse)]:size-11"
          >
            <Plus className="size-4" />
          </button>
        )}
      </DialogTrigger>

      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="gap-1 p-5 pb-3">
          <DialogTitle className="text-xl text-ink">New message</DialogTitle>
          <DialogDescription>
            Pick someone to start a direct message with.
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 pb-3">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
            />
            <Input
              autoFocus
              name="contact-search"
              autoComplete="off"
              aria-label="Search people"
              placeholder="Search by name or email"
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        <div className="max-h-80 min-h-48 overflow-y-auto border-t border-rule p-2">
          {users.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No one else is here yet"
              description="People who sign up will show up in this list."
            />
          ) : filteredUsers.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No match"
              description={`Nobody matches “${keyword.trim()}”.`}
            />
          ) : (
            <ul className="flex flex-col">
              {filteredUsers.map((user) => (
                <li key={user.id}>
                  <button
                    type="button"
                    onClick={() => handleSelect(user.id)}
                    className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-left transition-colors duration-[var(--dur-micro)] hover:bg-paper-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
                  >
                    <ChatAvatar
                      src={user.avatar ?? undefined}
                      alt={user.name}
                      size="md"
                      online={user.online}
                      surface="cotton"
                    />

                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-ink">
                        {user.name}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {user.email}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
