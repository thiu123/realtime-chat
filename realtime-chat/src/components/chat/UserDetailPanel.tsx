"use client";

import { ImageIcon, X } from "lucide-react";
import { useState } from "react";

import { ChatAvatar } from "./ChatAvatar";
import { ImageLightbox } from "./ImageLightbox";
import { Button } from "@/components/ui/button";
import { formatStatus } from "@/lib/utils";
import { useChatStore } from "@/stores/chat.store";
import type { User } from "@/types/chat";

interface UserDetailPanelProps {
  user: User;
  onClose: () => void;
}

/** Ảnh đã gửi trong cuộc trò chuyện này, lấy từ chính các tin nhắn đang mở. */
function SharedPhotos({ userName }: { userName: string }) {
  const messages = useChatStore((state) => state.messages);
  const [openSrc, setOpenSrc] = useState<string | null>(null);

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
                onClick={() => setOpenSrc(message.imageUrl ?? null)}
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

      {openSrc && (
        <ImageLightbox
          src={openSrc}
          description={`Photo from your conversation with ${userName}`}
          open
          onOpenChange={(open) => !open && setOpenSrc(null)}
        />
      )}
    </section>
  );
}

/** Cột phải: thông tin của người đang chat cùng và ảnh đã chia sẻ. */
export function UserDetailPanel({ user, onClose }: UserDetailPanelProps) {
  const status = formatStatus(user);

  return (
    <div className="flex h-full flex-col bg-paper">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-rule pr-3 pl-5">
        <h2 className="text-lg">Details</h2>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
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

        <SharedPhotos userName={user.name} />
      </div>
    </div>
  );
}
