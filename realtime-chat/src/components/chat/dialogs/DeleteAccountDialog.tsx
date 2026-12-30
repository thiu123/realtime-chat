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
import { useEndSession } from "@/hooks/useEndSession";
import { getErrorMessage } from "@/lib/errors";
import { deleteAccount } from "@/services/auth.service";
import { useUiStore } from "@/stores/ui.store";

function DeleteAccountForm() {
  const setDeleteAccountOpen = useUiStore((state) => state.setDeleteAccountOpen);
  const endSession = useEndSession();

  const [password, setPassword] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setIsDeleting(true);

    try {
      await deleteAccount(password);
      endSession();
    } catch (caught) {
      setError(getErrorMessage(caught, "Couldn’t delete your account. Try again."));
      setIsDeleting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="delete-account-password">Password</Label>
        <Input
          id="delete-account-password"
          type="password"
          autoComplete="current-password"
          autoFocus
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={isDeleting}
        />
      </div>

      <FormError message={error} />

      <DialogFooter>
        <Button variant="outline" onClick={() => setDeleteAccountOpen(false)}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="destructive"
          disabled={isDeleting || !password}
        >
          Delete account
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DeleteAccountDialog() {
  const open = useUiStore((state) => state.deleteAccountOpen);
  const onOpenChange = useUiStore((state) => state.setDeleteAccountOpen);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete your account?</DialogTitle>
          <DialogDescription>
            This can’t be undone. Your name, email, photo and saved items are
            removed. Messages you sent stay, but no longer show your name.
          </DialogDescription>
        </DialogHeader>

        <DeleteAccountForm />
      </DialogContent>
    </Dialog>
  );
}
