"use client";

import { differenceInMinutes, format, isToday, isYesterday } from "date-fns";
import { AlertCircle, Loader2 } from "lucide-react";
import { useEffect, useRef } from "react";

import { ChatAvatar } from "./ChatAvatar";
import { MessageRow } from "./MessageRow";
import { Button } from "@/components/ui/button";
import { useOlderMessages } from "@/hooks/useOlderMessages";
import { useAuthStore } from "@/stores/auth.store";
import { useChatStore } from "@/stores/chat.store";
import type { Message } from "@/types/chat";

interface MessageListProps {
  onEdit: (messageId: string, content: string) => void;
  onDelete: (messageId: string) => void;
}

/** Tin nhắn cách nhau quá số phút này thì tách thành cụm mới, có avatar và tên. */
const GROUP_GAP_MINUTES = 5;

/** Cách đáy bao nhiêu px thì vẫn coi là "đang đọc ở cuối" và tự cuộn khi có tin mới. */
const STICK_TO_BOTTOM_PX = 160;

/** Nhãn ngày ngăn cách giữa các nhóm tin nhắn: "Today" / "Yesterday" / "Oct 22, 2026". */
function getDateLabel(date: Date): string {
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";

  return format(date, "MMM d, yyyy");
}

/** Gom tin nhắn theo ngày, giữ nguyên thứ tự cũ -> mới. */
function groupMessagesByDate(messages: Message[]): [string, Message[]][] {
  const groups = new Map<string, Message[]>();

  for (const message of messages) {
    const date = new Date(message.timestamp);
    if (isNaN(date.getTime())) continue; // bỏ qua tin nhắn có ngày hỏng

    const label = getDateLabel(date);
    const group = groups.get(label) ?? [];
    group.push(message);
    groups.set(label, group);
  }

  return [...groups.entries()];
}

function DateSeparator({ label }: { label: string }) {
  return (
    <div className="relative my-3 flex items-center px-5">
      <div className="h-px flex-1 bg-rule" />
      <span className="mx-3 rounded-full border border-rule bg-cotton px-3 py-0.5 text-xs font-medium text-ink-2">
        {label}
      </span>
      <div className="h-px flex-1 bg-rule" />
    </div>
  );
}

/** Khung xương trong lúc tải lịch sử, có hình dạng giống các hàng tin nhắn thật. */
function MessageSkeleton() {
  return (
    <div role="status" aria-label="Loading messages" className="space-y-5 px-5 py-6">
      {[72, 48, 88, 36].map((width, index) => (
        <div key={index} className="flex animate-pulse gap-3">
          <div className="size-9 shrink-0 rounded-card bg-paper-3" />
          <div className="flex-1 space-y-2 pt-0.5">
            <div className="h-3.5 w-28 rounded bg-paper-3" />
            <div className="h-3.5 rounded bg-paper-2" style={{ width: `${width}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Đầu cuộc trò chuyện: giới thiệu người kia, giống phần mở đầu một DM trên Slack. */
function ConversationIntro({ name, avatar }: { name: string; avatar?: string }) {
  return (
    <div className="px-5 pt-8 pb-4">
      <ChatAvatar src={avatar} alt={name} size="lg" />
      <h2 className="mt-3 max-w-none text-xl">{name}</h2>
      <p className="mt-1 text-sm text-muted">
        This is the start of your direct message history with{" "}
        <span className="font-medium text-ink-2">{name}</span>.
      </p>
    </div>
  );
}

/**
 * Ô cố định ở đầu danh sách khi còn tin cũ để tải. Luôn cao bằng nhau dù đang tải, lỗi
 * hay rảnh, nếu không mỗi lần đổi trạng thái danh sách sẽ nhảy lên nhảy xuống.
 */
function OlderMessagesSlot({
  loading,
  error,
  onRetry,
}: {
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="flex h-12 items-center justify-center text-sm text-muted">
      {loading ? (
        <span role="status" className="flex items-center gap-2">
          <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          Loading older messages…
        </span>
      ) : error ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Couldn’t load older messages. Try again
        </Button>
      ) : null}
    </div>
  );
}

export function MessageList({ onEdit, onDelete }: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const stickRef = useRef(true);
  const lastCountRef = useRef(0);
  const firstIdRef = useRef<string | undefined>(undefined);
  const lastIdRef = useRef<string | undefined>(undefined);

  const messages = useChatStore((state) => state.messages);
  const loading = useChatStore((state) => state.messagesLoading);
  const error = useChatStore((state) => state.messagesError);
  const retryMessages = useChatStore((state) => state.retryMessages);
  const conversation = useChatStore((state) => state.activeConversation());
  const hasMore = useChatStore((state) => state.hasMoreMessages);
  const loadingOlder = useChatStore((state) => state.loadingOlder);
  const olderError = useChatStore((state) => state.olderError);
  const currentUser = useAuthStore((state) => state.user);
  const { loadOlder, loadIfNearTop } = useOlderMessages(scrollRef);

  // Có tin mới thì cuộn xuống cuối, trừ khi người dùng đang cuộn lên đọc tin cũ.
  useEffect(() => {
    const isFirstLoad = lastCountRef.current === 0;
    const firstMessage = messages[0];
    const lastMessage = messages[messages.length - 1];
    const sentByMe = lastMessage?.senderId === currentUser?.id;

    // Tin cũ vừa được chèn lên đầu (đầu đổi, cuối giữ nguyên): không được kéo người dùng
    // xuống đáy, vị trí cuộn do useOlderMessages lo.
    const isPrepend =
      !isFirstLoad &&
      firstMessage?.id !== firstIdRef.current &&
      lastMessage?.id === lastIdRef.current;

    lastCountRef.current = messages.length;
    firstIdRef.current = firstMessage?.id;
    lastIdRef.current = lastMessage?.id;

    if (isPrepend) return;

    if (!isFirstLoad && !stickRef.current && !sentByMe) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    bottomRef.current?.scrollIntoView({
      behavior: isFirstLoad || reduceMotion ? "auto" : "smooth",
    });
  }, [messages, currentUser?.id]);

  const handleScroll = () => {
    const element = scrollRef.current;
    if (!element) return;

    loadIfNearTop();

    stickRef.current =
      element.scrollHeight - element.scrollTop - element.clientHeight <
      STICK_TO_BOTTOM_PX;
  };

  if (!currentUser || !conversation) return null;

  const other = conversation.user;
  const messageGroups = groupMessagesByDate(messages);

  // Dấu "Sent / Seen" chỉ hiện ở tin cuối cùng của mình, đỡ rối mắt.
  const lastMine = [...messages]
    .reverse()
    .find((message) => message.senderId === currentUser.id);

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="pane-scroll min-h-0 flex-1"
    >
      {hasMore ? (
        <OlderMessagesSlot
          loading={loadingOlder}
          error={olderError}
          onRetry={() => void loadOlder()}
        />
      ) : (
        <ConversationIntro name={other.name} avatar={other.avatar} />
      )}

      {loading ? (
        <MessageSkeleton />
      ) : error ? (
        <div role="alert" className="mx-5 my-6 flex items-start gap-3 rounded-card border border-rule-2 bg-cotton p-4">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-error" />
          <div className="space-y-2">
            <p className="font-medium text-ink">Couldn’t load this conversation.</p>
            <p className="text-sm text-muted">
              Check your connection, then try again.
            </p>
            <Button variant="outline" size="sm" onClick={retryMessages}>
              Try again
            </Button>
          </div>
        </div>
      ) : messageGroups.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted">
          No messages yet. Say hello below.
        </p>
      ) : (
        messageGroups.map(([label, group]) => (
          <section key={label} aria-label={label}>
            <DateSeparator label={label} />

            {group.map((message, index) => {
              const previous = group[index - 1];
              const isMine = message.senderId === currentUser.id;
              const compact =
                Boolean(previous) &&
                previous.senderId === message.senderId &&
                differenceInMinutes(
                  new Date(message.timestamp),
                  new Date(previous.timestamp),
                ) < GROUP_GAP_MINUTES;

              return (
                <MessageRow
                  key={message.id}
                  message={message}
                  isMine={isMine}
                  compact={compact}
                  sender={isMine ? currentUser : other}
                  status={
                    message.id === lastMine?.id
                      ? message.read
                        ? "seen"
                        : "sent"
                      : undefined
                  }
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              );
            })}
          </section>
        ))
      )}

      <div ref={bottomRef} className="h-4" />
    </div>
  );
}
