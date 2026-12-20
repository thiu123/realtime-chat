"use client";

import { Hash, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { ChannelIcon } from "@/components/chat/shared/ChannelIcon";
import { EmptyState } from "@/components/chat/shared/EmptyState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/input";
import { joinChannel } from "@/hooks/useChannelActions";
import { getErrorMessage } from "@/lib/errors";
import { getPublicChannels } from "@/services/chat.service";
import { useUiStore } from "@/stores/ui.store";
import type { ApiChannelSummary } from "@/types/api";

// Tách riêng vì Radix chỉ gắn nội dung khi mở: mỗi lần mở lại danh sách được tải mới.
function ChannelList() {
  const setOpen = useUiStore((state) => state.setBrowseChannelsOpen);

  const [channels, setChannels] = useState<ApiChannelSummary[] | null>(null);
  const [keyword, setKeyword] = useState("");
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    getPublicChannels()
      .then((result) => {
        if (!cancelled) setChannels(result);
      })
      .catch((caught) => {
        if (cancelled) return;
        setChannels([]);
        setError(getErrorMessage(caught, "Couldn’t load channels. Try again."));
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    const normalized = keyword.trim().toLowerCase().replace(/^#/, "");
    if (!channels || !normalized) return channels ?? [];

    return channels.filter(
      (channel) =>
        channel.name.includes(normalized) ||
        (channel.description ?? "").toLowerCase().includes(normalized),
    );
  }, [channels, keyword]);

  const handleJoin = async (channel: ApiChannelSummary) => {
    setBusyId(channel.id);
    setError("");

    try {
      await joinChannel(channel.id);
      setOpen(false);
    } catch (caught) {
      setError(getErrorMessage(caught, "Couldn’t join the channel. Try again."));
      setBusyId("");
    }
  };

  return (
    <>
      <div className="px-5 pb-3">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          />
          <Input
            autoFocus
            autoComplete="off"
            aria-label="Search channels"
            placeholder="Search channels"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            className="pl-9"
          />
        </div>
      </div>

      {error && (
        <div className="px-5 pb-3">
          <FormError message={error} />
        </div>
      )}

      <div className="max-h-80 min-h-48 overflow-y-auto border-t border-rule p-2">
        {channels === null ? (
          <p role="status" className="p-4 text-sm text-muted">
            Loading channels…
          </p>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Hash}
            title={keyword.trim() ? "No match" : "No channels yet"}
            description={
              keyword.trim()
                ? `No channel matches “${keyword.trim()}”.`
                : "Create the first one from the Channels menu."
            }
          />
        ) : (
          <ul className="flex flex-col">
            {visible.map((channel) => (
              <li
                key={channel.id}
                className="flex min-h-11 items-center gap-3 rounded-md px-3 py-2"
              >
                <ChannelIcon
                  isPrivate={false}
                  className="size-4 shrink-0 text-muted"
                />

                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{channel.name}</p>
                  <p className="truncate text-xs text-muted">
                    {channel.memberCount}{" "}
                    {channel.memberCount === 1 ? "member" : "members"}
                    {channel.description ? ` · ${channel.description}` : ""}
                  </p>
                </div>

                <Button
                  variant={channel.isMember ? "outline" : "default"}
                  size="sm"
                  disabled={busyId === channel.id}
                  onClick={() => void handleJoin(channel)}
                >
                  {channel.isMember ? "Open" : "Join"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export function BrowseChannelsDialog() {
  const open = useUiStore((state) => state.browseChannelsOpen);
  const setOpen = useUiStore((state) => state.setBrowseChannelsOpen);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        <DialogHeader className="gap-1 p-5 pb-3">
          <DialogTitle className="text-xl text-ink">Browse channels</DialogTitle>
          <DialogDescription>
            Join a public channel to read and post in it.
          </DialogDescription>
        </DialogHeader>

        <ChannelList />
      </DialogContent>
    </Dialog>
  );
}
