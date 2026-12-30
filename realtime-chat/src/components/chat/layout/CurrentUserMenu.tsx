"use client";

import {
  Bell,
  KeyRound,
  LogOut,
  Monitor,
  Moon,
  Smile,
  Sun,
  UserPen,
  UserX,
  Volume2,
} from "lucide-react";
import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
import { StatusDialog } from "@/components/chat/dialogs/StatusDialog";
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
import { useEndSession } from "@/hooks/useEndSession";
import { logout } from "@/services/auth.service";
import {
  getNotificationPermission,
  requestNotificationPermission,
} from "@/lib/notifications";
import type { Theme } from "@/lib/theme";
import { formatStatus } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth.store";
import { useNotificationStore } from "@/stores/notification.store";
import { useThemeStore } from "@/stores/theme.store";
import { useUiStore } from "@/stores/ui.store";

export function CurrentUserMenu() {
  const user = useAuthStore((state) => state.user);
  const endSession = useEndSession();
  const status = formatStatus(user);

  // Hộp thoại nằm ngoài menu để menu đóng lại thì hộp thoại vẫn còn.
  const setStatusDialogOpen = useUiStore((state) => state.setStatusDialogOpen);
  const setProfileDialogOpen = useUiStore((state) => state.setProfileDialogOpen);
  const setPasswordDialogOpen = useUiStore((state) => state.setPasswordDialogOpen);
  const setBlockedDialogOpen = useUiStore((state) => state.setBlockedDialogOpen);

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

  /** Phải xin quyền ngay trong cú bấm (Safari từ chối nếu không); chỉ lưu "bật" khi được cấp quyền. */
  const handleDesktopChange = async (checked: boolean) => {
    if (!checked) {
      setDesktopEnabled(false);
      return;
    }

    const permission = await requestNotificationPermission();
    setDesktopEnabled(permission === "granted");
  };

  const handleLogout = () => {
    // Xoá phiên dù báo server được hay không; phải đọc refresh token TRƯỚC khi endSession.
    const { refreshToken } = useAuthStore.getState();
    if (refreshToken) {
      void logout(refreshToken).catch((error: unknown) => {
        console.error("Không báo được cho server khi đăng xuất:", error);
      });
    }

    endSession();
  };

  return (
    <>
      {/* modal={false}: nếu không, mở hộp thoại từ mục menu sẽ khoá chuột cả trang. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Account menu"
            className="relative flex size-9 cursor-pointer items-center justify-center rounded-card transition-opacity duration-[var(--dur-micro)] hover:opacity-85 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <ChatAvatar
              src={user?.avatar}
              alt={user?.name ?? "You"}
              size="sm"
              online
              surface="board"
            />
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
            onSelect={() => setProfileDialogOpen(true)}
          >
            <UserPen />
            Edit profile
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

          {/* Đọc quyền trình duyệt ở đây an toàn: menu chỉ vẽ sau khi mở, ở phía trình duyệt. */}
          {getNotificationPermission() !== "unsupported" && (
            <DropdownMenuCheckboxItem
              checked={
                desktopEnabled && getNotificationPermission() === "granted"
              }
              disabled={getNotificationPermission() === "denied"}
              onCheckedChange={(checked) => void handleDesktopChange(checked)}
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
    </>
  );
}
