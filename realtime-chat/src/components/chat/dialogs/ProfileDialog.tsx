"use client";

import { Camera, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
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
import {
  changeMyAvatar,
  removeMyAvatar,
  renameMe,
} from "@/hooks/useProfileActions";
import { getErrorMessage } from "@/lib/errors";
import { IMAGE_ACCEPT } from "@/lib/files";
import { useAuthStore } from "@/stores/auth.store";
import { useUiStore } from "@/stores/ui.store";

// Khớp UpdateUserDto ở backend.
const MAX_NAME_LENGTH = 50;

function ProfileForm() {
  const user = useAuthStore((state) => state.user);
  const setProfileDialogOpen = useUiStore((state) => state.setProfileDialogOpen);
  const setDeleteAccountOpen = useUiStore((state) => state.setDeleteAccountOpen);

  const [name, setName] = useState(user?.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const run = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    setError("");
    try {
      await action();
      return true;
    } catch (caught) {
      setError(getErrorMessage(caught, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter a name.");
      return;
    }

    const saved =
      trimmed === user?.name ||
      (await run(() => renameMe(trimmed), "Couldn’t save your name. Try again."));
    if (saved) setProfileDialogOpen(false);
  };

  const handlePickAvatar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (file) {
      void run(
        () => changeMyAvatar(file),
        "Couldn’t change your photo. Try again.",
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="flex items-center gap-4">
        <ChatAvatar src={user?.avatar} alt={user?.name ?? "You"} size="xl" />

        <div className="grid gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            <Camera />
            Change photo
          </Button>
          {user?.avatar && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(removeMyAvatar, "Couldn’t remove your photo. Try again.")
              }
            >
              Remove photo
            </Button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={IMAGE_ACCEPT}
          aria-label="Choose a new photo"
          onChange={handlePickAvatar}
          className="hidden"
        />
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="profile-name">Name</Label>
        <Input
          id="profile-name"
          autoComplete="name"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
          disabled={busy}
        />
      </div>

      <FormError message={error} />

      <DialogFooter className="sm:justify-between">
        <Button
          variant="ghost"
          className="text-error hover:text-error"
          disabled={busy}
          onClick={() => {
            setProfileDialogOpen(false);
            setDeleteAccountOpen(true);
          }}
        >
          <Trash2 />
          Delete account
        </Button>
        <Button type="submit" disabled={busy}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ProfileDialog() {
  const open = useUiStore((state) => state.profileDialogOpen);
  const onOpenChange = useUiStore((state) => state.setProfileDialogOpen);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit profile</DialogTitle>
          <DialogDescription>
            Everyone you chat with sees your name and photo.
          </DialogDescription>
        </DialogHeader>

        <ProfileForm />
      </DialogContent>
    </Dialog>
  );
}
