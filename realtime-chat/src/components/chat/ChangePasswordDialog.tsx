"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import { changePassword } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { useUiStore } from "@/stores/ui.store";

/** Khớp backend (CreateUserDto): mật khẩu tối thiểu 6 ký tự. */
const MIN_PASSWORD_LENGTH = 6;

/** Form nằm riêng một component để mỗi lần mở lại, các ô tự trống (xem StatusDialog). */
function ChangePasswordForm() {
  const setPasswordDialogOpen = useUiStore((state) => state.setPasswordDialogOpen);
  const showNotice = useUiStore((state) => state.showNotice);
  const setTokens = useAuthStore((state) => state.setTokens);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setError(`The new password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords don’t match.");
      return;
    }

    setIsSaving(true);
    try {
      const auth = await changePassword({ currentPassword, newPassword });
      // Server đã thu hồi mọi refresh token cũ (kể cả của phiên này): bắt buộc lưu cặp mới,
      // không thì lần làm mới token kế tiếp sẽ bị từ chối và đá ra trang đăng nhập.
      setTokens(auth.access_token, auth.refresh_token);
      showNotice("Password changed. Other devices were signed out.");
      setPasswordDialogOpen(false);
    } catch (caught) {
      setError(getErrorMessage(caught, "Couldn’t change the password. Try again."));
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="current-password">Current password</Label>
        <Input
          id="current-password"
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          disabled={isSaving}
        />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="new-password">New password</Label>
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          value={newPassword}
          onChange={(event) => setNewPassword(event.target.value)}
          disabled={isSaving}
        />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="confirm-new-password">Confirm new password</Label>
        <Input
          id="confirm-new-password"
          type="password"
          autoComplete="new-password"
          required
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          disabled={isSaving}
        />
      </div>

      <FormError message={error} />

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => setPasswordDialogOpen(false)}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isSaving}>
          Change password
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Hộp thoại đổi mật khẩu, mở từ menu tài khoản. Mở/đóng qua `passwordDialogOpen` ở ui.store. */
export function ChangePasswordDialog() {
  const open = useUiStore((state) => state.passwordDialogOpen);
  const onOpenChange = useUiStore((state) => state.setPasswordDialogOpen);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>
            You’ll stay signed in here. Your other devices will be signed out.
          </DialogDescription>
        </DialogHeader>

        <ChangePasswordForm />
      </DialogContent>
    </Dialog>
  );
}
