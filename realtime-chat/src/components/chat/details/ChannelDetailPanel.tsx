"use client";

import { LogOut, Pencil, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";

import { ChannelIcon } from "@/components/chat/shared/ChannelIcon";
import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
import { DetailsPanelHeader } from "./DetailsPanelHeader";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import {
  deleteChannel,
  leaveChannel,
  updateChannel,
} from "@/hooks/useChannelActions";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { getErrorMessage } from "@/lib/errors";
import { useUiStore } from "@/stores/ui.store";

const GENERAL_CHANNEL = "general";

function AboutSection() {
  const { conversation } = useChatParticipants();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  if (!conversation) return null;

  const isGeneral = conversation.name === GENERAL_CHANNEL;

  const startEditing = () => {
    setName(conversation.name);
    setDescription(conversation.description);
    setError("");
    setEditing(true);
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError("");

    try {
      await updateChannel(conversation.id, { name, description });
      setEditing(false);
    } catch (caught) {
      setError(getErrorMessage(caught, "Couldn’t save the channel. Try again."));
    } finally {
      setIsSaving(false);
    }
  };

  if (editing) {
    return (
      <form onSubmit={handleSave} className="grid gap-3 p-5">
        <div className="grid gap-1.5">
          <label htmlFor="edit-channel-name" className="text-sm font-medium text-ink">
            Name
          </label>
          <Input
            id="edit-channel-name"
            value={name}
            maxLength={80}
            disabled={isGeneral}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
          />
        </div>

        <div className="grid gap-1.5">
          <label htmlFor="edit-channel-description" className="text-sm font-medium text-ink">
            Description
          </label>
          <Input
            id="edit-channel-description"
            value={description}
            maxLength={250}
            autoComplete="off"
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>

        <FormError message={error} />

        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={isSaving || !name.trim()}>
            Save
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ChannelIcon
            isPrivate={conversation.isPrivate}
            className="size-5 shrink-0 text-ink-2"
          />
          <h3 className="truncate text-xl">{conversation.name}</h3>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={startEditing}
          title="Edit channel"
          aria-label="Edit channel"
        >
          <Pencil />
        </Button>
      </div>

      <p className="mt-2 text-sm text-ink">
        {conversation.description || (
          <span className="text-muted">No description yet.</span>
        )}
      </p>
      <p className="mt-2 text-xs text-muted">
        {conversation.isPrivate ? "Private channel" : "Public channel"}
      </p>
    </div>
  );
}

function MembersSection() {
  const { me, conversation } = useChatParticipants();
  const setAddMembersOpen = useUiStore((state) => state.setAddMembersOpen);

  if (!conversation) return null;

  return (
    <section aria-labelledby="members-heading" className="border-t border-rule p-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 id="members-heading" className="text-md">
          Members ({conversation.members.length})
        </h3>
        <Button variant="outline" size="sm" onClick={() => setAddMembersOpen(true)}>
          <UserPlus />
          Add
        </Button>
      </div>

      <ul className="grid gap-2">
        {conversation.members.map((member) => (
          <li key={member.id} className="flex items-center gap-3">
            <ChatAvatar
              src={member.avatar}
              alt={member.name}
              size="sm"
              online={member.online}
              surface="paper"
            />
            <span className="min-w-0 flex-1 truncate text-sm text-ink">
              {member.name}
              {member.id === me?.id && <span className="text-muted"> (you)</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ChannelActions() {
  const { me, conversation } = useChatParticipants();
  const [confirming, setConfirming] = useState<"leave" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!conversation || conversation.name === GENERAL_CHANNEL) return null;

  const canDelete = conversation.createdById === me?.id;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");

    try {
      await action();
    } catch (caught) {
      setError(getErrorMessage(caught, "Something went wrong. Try again."));
      setBusy(false);
    }
  };

  return (
    <section className="grid gap-2 border-t border-rule p-5">
      {confirming ? (
        <div role="alertdialog" className="grid gap-2 rounded-input border border-rule-2 p-3">
          <p className="text-sm text-ink">
            {confirming === "leave"
              ? `Leave #${conversation.name}? You can rejoin later if it’s public.`
              : `Delete #${conversation.name}? Every message in it will be lost.`}
          </p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" autoFocus onClick={() => setConfirming(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={() =>
                void run(() =>
                  confirming === "leave"
                    ? leaveChannel(conversation.id)
                    : deleteChannel(conversation.id),
                )
              }
            >
              {confirming === "leave" ? "Leave" : "Delete"}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <Button variant="outline" onClick={() => setConfirming("leave")}>
            <LogOut />
            Leave channel
          </Button>
          {canDelete && (
            <Button variant="outline" onClick={() => setConfirming("delete")}>
              <Trash2 />
              Delete channel
            </Button>
          )}
        </>
      )}

      <FormError message={error} />
    </section>
  );
}

export function ChannelDetailPanel() {
  return (
    <div className="flex h-full flex-col bg-paper">
      <DetailsPanelHeader title="Channel details" />

      <div className="pane-scroll min-h-0 flex-1">
        <AboutSection />
        <MembersSection />
        <ChannelActions />
      </div>
    </div>
  );
}
