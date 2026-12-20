/** Backend chỉ nhận từ khoá dài 1..100 ký tự. */
export const MAX_SEARCH_LENGTH = 100;

/** Từ khoá đã gọn gàng để gửi lên server: bỏ khoảng trắng hai đầu và cắt cho vừa giới hạn. */
export function normalizeSearchKeyword(keyword: string): string {
  return keyword.trim().slice(0, MAX_SEARCH_LENGTH);
}

/**
 * Cắt một đoạn ngắn quanh chỗ từ khoá xuất hiện đầu tiên, để dòng kết quả luôn thấy từ khoá
 * dù tin nhắn rất dài. Không tìm thấy (ví dụ server khớp theo cách khác) thì lấy phần đầu.
 */
export function makeSnippet(
  text: string,
  keyword: string,
  maxLength = 90,
): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= maxLength) return flat;

  const index = flat.toLowerCase().indexOf(keyword.trim().toLowerCase());
  if (index === -1) return `${flat.slice(0, maxLength)}…`;

  // Lùi lại một chút để thấy chữ đứng trước từ khoá.
  const start = Math.max(0, index - Math.floor(maxLength / 3));
  const end = Math.min(flat.length, start + maxLength);

  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}

/**
 * Tách chuỗi thành các đoạn, đánh dấu đoạn nào là từ khoá, để vẽ chữ nổi bật.
 * Không dùng RegExp từ chuỗi người dùng gõ (dấu như `(` `*` sẽ làm hỏng hoặc gây lỗi),
 * nên tìm bằng indexOf trên bản viết thường.
 */
export function splitByKeyword(
  text: string,
  keyword: string,
): { text: string; match: boolean }[] {
  const needle = keyword.trim().toLowerCase();
  if (!needle) return [{ text, match: false }];

  const lower = text.toLowerCase();
  const parts: { text: string; match: boolean }[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const index = lower.indexOf(needle, cursor);
    if (index === -1) break;

    if (index > cursor) {
      parts.push({ text: text.slice(cursor, index), match: false });
    }
    parts.push({ text: text.slice(index, index + needle.length), match: true });
    cursor = index + needle.length;
  }

  if (cursor < text.length) {
    parts.push({ text: text.slice(cursor), match: false });
  }

  return parts;
}
