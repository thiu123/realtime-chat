"use client";

import { Ban, Flag, ImageIcon, UserCheck, X } from "lucide-react";
import { useState } from "react";

import { ChatAvatar } from "./ChatAvatar";
import { Button } from "@/components/ui/button";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { blockUser, unblockUser } from "@/hooks/useModerationActions";
import { getErrorMessage } from "@/lib/errors";
import { formatStatus } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import { selectIsBlocked, useModerationStore } from "@/stores/moderation.store";
import { useUiStore } from "@/stores/ui.store";

/** Ảnh đã gửi trong cuộc trò chuyện này, lấy từ chính các tin nhắn đang mở. */
function SharedPhotos() {
  const userName = useChatParticipants().other?.name ?? "";
  const messages = useChatStore((state) => state.messages);
  const openLightbox = useUiStore((state) => state.openLightbox);

  const photos = messages.filter((message) => Boolean(message.imageUrl));

  return (
    <section aria-labelledby="photos-heading" className="border-t border-rule p-5">
      <h3 id="photos-heading" className="mb-3 text-md">
        Photos
      </h3>

      {photos.length === 0 ? (
        <p className="flex items-start gap-2 text-sm text-muted">
          <ImageIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Photos you and {userName} send will collect here.
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-1.5">
          {photos.map((message) => (
            <li key={message.id}>
              <button
                type="button"
                onClick={() =>
                  openLightbox(
                    message.imageUrl ?? "",
                    `Photo from your conversation with ${userName}`,
                  )
                }
                aria-label="Open photo"
                className="block aspect-square w-full cursor-zoom-in overflow-hidden rounded-input border border-rule focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- ảnh là chuỗi base64 */}
                <img
                  src={message.imageUrl}
                  alt=""
                  className="size-full object-cover"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Chặn / bỏ chặn và báo cáo người đang chat cùng. Chặn là hai chiều nên phải xác nhận trước;
 * bỏ chặn thì không cần. Panel gắn `key` theo người để trạng thái "đang xác nhận" không dính sang người khác.
 */
function SafetyActions() {
  const { other } = useChatParticipants();
  const isBlocked = useModerationStore(selectIsBlocked(other?.id));
  const openReport = useUiStore((state) => state.openReport);
  const showNotice = useUiStore((state) => state.showNotice);

  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!other) return null;

  const toggleBlock = async () => {
    setBusy(true);
    try {
      if (isBlocked) {
        await unblockUser(other.id);
      } else {
        await blockUser(other);
      }
      setConfirming(false);
    } catch (caught) {
      showNotice(getErrorMessage(caught, "Couldn’t update the block. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="safety-heading" className="border-t border-rule p-5">
      <h3 id="safety-heading" className="mb-3 text-md">
        Privacy and safety
      </h3>

      <div className="grid gap-2">
        {confirming ? (
          <div role="alertdialog" aria-label={`Block ${other.name}?`} className="grid gap-2 rounded-input border border-rule-2 p-3">
            <p className="text-sm text-ink">
              Block {other.name}? Neither of you will be able to message the other.
            </p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" autoFocus onClick={() => setConfirming(false)}>
                Cancel
              </Button>
              <Button variant="destructive" size="sm" disabled={busy} onClick={() => void toggleBlock()}>
                Block
              </Button>
            </div>
          </div>
        ) : isBlocked ? (
          <Button variant="outline" disabled={busy} onClick={() => void toggleBlock()}>
            <UserCheck />
            Unblock {other.name}
          </Button>
        ) : (
          <Button variant="outline" onClick={() => setConfirming(true)}>
            <Ban />
            Block {other.name}
          </Button>
        )}

        <Button
          variant="outline"
          onClick={() => openReport({ userId: other.id, userName: other.name })}
        >
          <Flag />
          Report {other.name}
        </Button>
      </div>
    </section>
  );
}

/** Cột phải: thông tin của người đang chat cùng, ảnh đã chia sẻ, chặn và báo cáo. */
export function UserDetailPanel() {
  const { other: user } = useChatParticipants();
  const setDetailsOpen = useUiStore((state) => state.setDetailsOpen);

  if (!user) return null;

  const status = formatStatus(user);

  return (
    <div className="flex h-full flex-col bg-paper">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-rule pr-3 pl-5">
        <h2 className="text-lg">Details</h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setDetailsOpen(false)}
          aria-label="Close details"
          title="Close details"
          className="[@media(pointer:coarse)]:size-11"
        >
          <X />
        </Button>
      </div>

      <div className="pane-scroll min-h-0 flex-1">
        <div className="p-5">
          <ChatAvatar
            src={user.avatar}
            alt={user.name}
            size="xl"
            online={user.online}
            surface="paper"
          />

          <h3 className="mt-4 max-w-none text-xl">{user.name}</h3>
          <p className="mt-1 text-sm text-muted">
            {user.online ? "Online" : "Offline"}
          </p>
          {status && <p className="mt-2 text-sm text-ink">{status}</p>}
        </div>

        <SharedPhotos />
        <SafetyActions key={user.id} />
      </div>
    </div>
  );
}
