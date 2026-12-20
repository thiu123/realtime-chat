"use client";

import { Hash, ListFilter, Plus } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUiStore } from "@/stores/ui.store";

// modal={false}: hộp thoại nằm ngoài menu nên không để menu khoá con trỏ của trang.
export function ChannelsMenu() {
  const setCreateChannelOpen = useUiStore((state) => state.setCreateChannelOpen);
  const setBrowseChannelsOpen = useUiStore(
    (state) => state.setBrowseChannelsOpen,
  );

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title="Add or browse channels"
          aria-label="Add or browse channels"
          className="flex size-6 cursor-pointer items-center justify-center rounded-md text-board-muted transition-colors duration-[var(--dur-micro)] hover:bg-board-2 hover:text-board-type focus-visible:outline-2 focus-visible:outline-accent [@media(pointer:coarse)]:size-11"
        >
          <Plus className="size-4" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem
          className="cursor-pointer"
          onSelect={() => setCreateChannelOpen(true)}
        >
          <Hash />
          Create a channel
        </DropdownMenuItem>
        <DropdownMenuItem
          className="cursor-pointer"
          onSelect={() => setBrowseChannelsOpen(true)}
        >
          <ListFilter />
          Browse channels
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
