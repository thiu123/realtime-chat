"use client";

import { Camera, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";

import { ChatAvatar } from "./Avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAvatarUpload } from "@/hooks/useAvatarUpload";
import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";

/**
 * Ảnh đại diện của mình ở góc phải thanh trên cùng, bấm vào ra menu:
 * đổi ảnh đại diện / đăng xuất.
 */
export function CurrentUserMenu() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const resetChat = useChatStore((state) => state.reset);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { isUploading, uploadAvatar } = useAvatarUpload();

  const handleLogout = () => {
    clearAuth();
    // Xoá luôn dữ liệu chat, nếu không người đăng nhập sau sẽ thấy chat của người trước.
    resetChat();
    router.replace("/login");
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (file) void uploadAvatar(file);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Account menu"
            aria-busy={isUploading}
            className="relative flex size-9 cursor-pointer items-center justify-center rounded-card transition-opacity duration-[var(--dur-micro)] hover:opacity-85 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <ChatAvatar
              src={user?.avatar}
              alt={user?.name ?? "You"}
              size="sm"
              online
              surface="board"
            />

            {isUploading && (
              <span className="absolute inset-0 m-auto flex size-7 items-center justify-center rounded-md bg-scrim">
                <span className="size-3.5 animate-spin rounded-full border-2 border-board-type border-t-transparent" />
              </span>
            )}
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" side="bottom" className="w-60">
          <DropdownMenuLabel className="font-normal">
            <p className="truncate text-sm font-semibold text-ink">
              {user?.name}
            </p>
            <p className="truncate text-xs text-muted">{user?.email}</p>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            className="cursor-pointer"
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera />
            Change avatar
          </DropdownMenuItem>

          <DropdownMenuItem className="cursor-pointer" onClick={handleLogout}>
            <LogOut />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        aria-label="Choose a new avatar"
        onChange={handleFileChange}
        className="hidden"
      />
    </>
  );
}
