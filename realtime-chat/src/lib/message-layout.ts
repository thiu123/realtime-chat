import { differenceInMinutes, format, isToday, isYesterday } from "date-fns";

import type { Message, MessageDateGroup } from "@/types/chat";

const GROUP_GAP_MINUTES = 5;

function getDateLabel(date: Date): string {
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";

  return format(date, "MMM d, yyyy");
}

export const formatReplyCount = (count: number): string =>
  count === 1 ? "1 reply" : `${count} replies`;

export function formatLastReply(isoDate: string): string {
  const date = new Date(isoDate);
  return isToday(date)
    ? `today at ${format(date, "HH:mm")}`
    : format(date, "MMM d 'at' HH:mm");
}

export function layoutMessages(
  messages: Message[],
  currentUserId: string,
): MessageDateGroup[] {
  const lastMineId = messages.findLast(
    (message) => message.senderId === currentUserId,
  )?.id;

  const groups = new Map<string, MessageDateGroup>();

  for (const message of messages) {
    const date = new Date(message.timestamp);
    if (isNaN(date.getTime())) continue; // bỏ qua tin nhắn có ngày hỏng

    const label = getDateLabel(date);
    const group = groups.get(label) ?? { label, items: [] };
    const previous = group.items[group.items.length - 1]?.message;

    const compact =
      previous !== undefined &&
      !message.replyToId &&
      previous.senderId === message.senderId &&
      differenceInMinutes(date, new Date(previous.timestamp)) <
        GROUP_GAP_MINUTES;

    const status =
      message.id === lastMineId ? (message.read ? "seen" : "sent") : undefined;

    group.items.push({ message, compact, status });
    groups.set(label, group);
  }

  return [...groups.values()];
}
