import { differenceInMinutes, format, isToday, isYesterday } from "date-fns";

import type { Message, MessageDateGroup } from "@/types/chat";

/** Tin nhắn cách nhau quá số phút này thì tách thành cụm mới, có avatar và tên. */
const GROUP_GAP_MINUTES = 5;

/** Nhãn ngày ngăn cách giữa các nhóm tin nhắn: "Today" / "Yesterday" / "Oct 22, 2026". */
function getDateLabel(date: Date): string {
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";

  return format(date, "MMM d, yyyy");
}

/**
 * Tính cách hiển thị danh sách tin nhắn, kiểu Slack:
 * - gom theo ngày, giữ thứ tự cũ -> mới;
 * - tin nối tiếp của cùng một người trong vòng vài phút thì "gọn" (không lặp avatar, tên);
 * - chỉ tin cuối cùng của mình mới có dấu "Sent / Seen", đỡ rối mắt.
 *
 * Để ở đây (hàm thuần, không đụng React) thay vì trong component: mỗi dòng tin chỉ cần
 * nhận một `item` đã tính sẵn, và logic này đọc được mà không phải lướt qua JSX.
 */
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
