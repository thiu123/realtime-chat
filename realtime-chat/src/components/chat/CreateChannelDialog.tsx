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
import { createChannel } from "@/hooks/useChannelActions";
import { getErrorMessage } from "@/lib/errors";
import { useUiStore } from "@/stores/ui.store";

// Khớp giới hạn của backend.
const MAX_NAME_LENGTH = 80;
const MAX_DESCRIPTION_LENGTH = 250;

// Tách riêng vì Radix chỉ gắn nội dung khi mở: mỗi lần mở lại form tự trống.
function CreateChannelForm() {
  const setOpen = useUiStore((state) => state.setCreateChannelOpen);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;

    setIsSaving(true);
    setError("");

    try {
      await createChannel({
        name,
        description: description.trim() || undefined,
        isPrivate,
      });
      setOpen(false);
    } catch (caught) {
      setError(getErrorMessage(caught, "Couldn’t create the channel. Try again."));
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-1.5">
        <label htmlFor="channel-name" className="text-sm font-medium text-ink">
          Name
        </label>
        <Input
          id="channel-name"
          autoFocus
          autoComplete="off"
          placeholder="e.g. design-team"
          maxLength={MAX_NAME_LENGTH}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <p className="text-xs text-muted">
          Letters, numbers, hyphens and underscores. Spaces become hyphens.
        </p>
      </div>

      <div className="grid gap-1.5">
        <label
          htmlFor="channel-description"
          className="text-sm font-medium text-ink"
        >
          Description (optional)
        </label>
        <Input
          id="channel-description"
          autoComplete="off"
          maxLength={MAX_DESCRIPTION_LENGTH}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </div>

      <label className="flex cursor-pointer items-start gap-3 text-sm text-ink">
        <input
          type="checkbox"
          checked={isPrivate}
          onChange={(event) => setIsPrivate(event.target.checked)}
          className="mt-0.5 size-4 accent-accent-2"
        />
        <span>
          <span className="block font-medium">Make private</span>
          <span className="block text-xs text-muted">
            Only people you add can find and join this channel.
          </span>
        </span>
      </label>

      <FormError message={error} />

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={!name.trim() || isSaving}>
          Create channel
        </Button>
      </DialogFooter>
    </form>
  );
}

export function CreateChannelDialog() {
  const open = useUiStore((state) => state.createChannelOpen);
  const setOpen = useUiStore((state) => state.setCreateChannelOpen);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create a channel</DialogTitle>
          <DialogDescription>
            Channels are where a team talks about a topic. You can add people
            after it’s created.
          </DialogDescription>
        </DialogHeader>

        <CreateChannelForm />
      </DialogContent>
    </Dialog>
  );
}
