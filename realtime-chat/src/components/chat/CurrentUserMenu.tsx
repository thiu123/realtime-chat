"use client";

import {
  Bell,
  Camera,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Smile,
  Sun,
  UserX,
  Volume2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef } from "react";

import { ChatAvatar } from "./ChatAvatar";
import { StatusDialog } from "./StatusDialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAvatarUpload } from "@/hooks/useAvatarUpload";
import { logout } from "@/services/auth.service";
import { useModerationStore } from "@/stores/moderation.store";
import { useSavedStore } from "@/stores/saved.store";
import {
  getNotificationPermission,
  requestNotificationPermission,
} from "@/lib/notifications";
import type { Theme } from "@/lib/theme";
import { formatStatus } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";
import { useNotificationStore } from "@/stores/notification.store";
import { useThemeStore } from "@/stores/theme.store";
import { useUiStore } from "@/stores/ui.store";

/**
 * Ảnh đại diện của mình ở góc phải thanh trên cùng, bấm vào ra menu:
 * đặt trạng thái / đổi ảnh đại diện / chủ đề sáng-tối / thông báo / đăng xuất.
 */
export function CurrentUserMenu() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const resetChat = useChatStore((state) => state.reset);
  const status = formatStatus(user);

  const fileInputRef = useRef<HTMLInputElement>(null);
  // Hộp thoại trạng thái nằm NGOÀI menu: menu đóng lại thì hộp thoại vẫn còn.
  const setStatusDialogOpen = useUiStore((state) => state.setStatusDialogOpen);
  const resetUi = useUiStore((state) => state.reset);
  const setPasswordDialogOpen = useUiStore((state) => state.setPasswordDialogOpen);
  const setBlockedDialogOpen = useUiStore((state) => state.setBlockedDialogOpen);
  const { isUploading, uploadAvatar } = useAvatarUpload();

  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const desktopEnabled = useNotificationStore((state) => state.desktopEnabled);
  const soundEnabled = useNotificationStore((state) => state.soundEnabled);
  const setDesktopEnabled = useNotificationStore(
    (state) => state.setDesktopEnabled,
  );
  const setSoundEnabled = useNotificationStore(
    (state) => state.setSoundEnabled,
  );

  /**
   * Bật thông báo hệ điều hành. Phải xin quyền ngay trong cú bấm này: trình duyệt (nhất là Safari)
   * từ chối hộp thoại xin quyền nếu nó không đến từ thao tác của người dùng.
   * Chỉ lưu "bật" khi được cấp quyền, nếu không công tắc sẽ sáng mà chẳng có thông báo nào hiện.
   */
  const handleDesktopChange = async (checked: boolean) => {
    if (!checked) {
      setDesktopEnabled(false);
      return;
    }

    const permission = await requestNotificationPermission();
    setDesktopEnabled(permission === "granted");
  };

  const handleLogout = () => {
    // Báo server huỷ refresh token, rồi xoá phiên DÙ báo được hay không (mất mạng cũng phải đăng xuất
    // được). Phải đọc refresh token TRƯỚC khi clearAuth xoá nó.
    const { refreshToken } = useAuthStore.getState();
    if (refreshToken) {
      void logout(refreshToken).catch((error: unknown) => {
        console.error("Không báo được cho server khi đăng xuất:", error);
      });
    }

    clearAuth();
    // Xoá luôn dữ liệu chat, nếu không người đăng nhập sau sẽ thấy chat của người trước.
    resetChat();
    useSavedStore.getState().reset();
    useModerationStore.getState().reset();
    resetUi();
    router.replace("/login");
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (file) void uploadAvatar(file);
  };

  return (
    <>
      {/* modal={false}: nếu không, mở hộp thoại từ một mục menu sẽ làm trang bị khoá chuột. */}
      <DropdownMenu modal={false}>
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
            {status && (
              <p className="mt-1 truncate text-xs text-ink">{status}</p>
            )}
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={() => setStatusDialogOpen(true)}
          >
            <Smile />
            Set status
          </DropdownMenuItem>

          <DropdownMenuItem
            className="cursor-pointer"
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera />
            Change avatar
          </DropdownMenuItem>

          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={() => setPasswordDialogOpen(true)}
          >
            <KeyRound />
            Change password
          </DropdownMenuItem>

          <DropdownMenuItem
            className="cursor-pointer"
            onSelect={() => setBlockedDialogOpen(true)}
          >
            <UserX />
            Blocked users
          </DropdownMenuItem>

          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="cursor-pointer">
              <Sun />
              Theme
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup
                value={theme}
                onValueChange={(value) => setTheme(value as Theme)}
              >
                <DropdownMenuRadioItem value="light" className="cursor-pointer">
                  <Sun />
                  Light
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="dark" className="cursor-pointer">
                  <Moon />
                  Dark
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="system" className="cursor-pointer">
                  <Monitor />
                  System
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuSeparator />

          {/* Đọc quyền của trình duyệt ở đây là an toàn: nội dung menu chỉ được vẽ sau khi mở, ở phía trình duyệt. */}
          {getNotificationPermission() !== "unsupported" && (
            <DropdownMenuCheckboxItem
              checked={
                desktopEnabled && getNotificationPermission() === "granted"
              }
              disabled={getNotificationPermission() === "denied"}
              onCheckedChange={(checked) => void handleDesktopChange(checked)}
              // Giữ menu mở để người dùng còn thấy kết quả sau khi trả lời hộp thoại xin quyền.
              onSelect={(event) => event.preventDefault()}
              className="cursor-pointer"
            >
              <Bell />
              {getNotificationPermission() === "denied"
                ? "Desktop alerts (blocked in browser)"
                : "Desktop alerts"}
            </DropdownMenuCheckboxItem>
          )}

          <DropdownMenuCheckboxItem
            checked={soundEnabled}
            onCheckedChange={setSoundEnabled}
            onSelect={(event) => event.preventDefault()}
            className="cursor-pointer"
          >
            <Volume2 />
            Message sound
          </DropdownMenuCheckboxItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem className="cursor-pointer" onClick={handleLogout}>
            <LogOut />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <StatusDialog />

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
