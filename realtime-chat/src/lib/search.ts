// Backend chỉ nhận từ khoá dài 1..100 ký tự.
export const MAX_SEARCH_LENGTH = 100;

export function normalizeSearchKeyword(keyword: string): string {
  return keyword.trim().slice(0, MAX_SEARCH_LENGTH);
}

// Không tìm thấy từ khoá (vd server khớp theo cách khác) thì lấy phần đầu.
export function makeSnippet(
  text: string,
  keyword: string,
  maxLength = 90,
): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= maxLength) return flat;

  const index = flat.toLowerCase().indexOf(keyword.trim().toLowerCase());
  if (index === -1) return `${flat.slice(0, maxLength)}…`;

  const start = Math.max(0, index - Math.floor(maxLength / 3));
  const end = Math.min(flat.length, start + maxLength);

  return `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
}

// Dùng indexOf trên bản viết thường, không dùng RegExp từ chuỗi người dùng gõ (dấu như `(` `*` sẽ gây lỗi).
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
