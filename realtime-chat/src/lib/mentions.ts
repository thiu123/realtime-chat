const MENTION_QUERY = /(?<![\p{L}\p{N}_.])@([^@\n]{0,40})$/u;

const MAX_SUGGESTIONS = 8;

const normalize = (text: string) => text.normalize("NFC").toLowerCase();

export interface MentionQuery {
  start: number;
  query: string;
}

export function findMentionQuery(
  text: string,
  caret: number,
): MentionQuery | null {
  const match = MENTION_QUERY.exec(text.slice(0, caret));
  if (!match || match[1].startsWith(" ")) return null;

  return { start: match.index, query: match[1] };
}

export function filterByName<T extends { name: string }>(
  members: T[],
  query: string,
): T[] {
  const wanted = normalize(query);

  return members
    .filter((member) => {
      const name = normalize(member.name);
      return name.startsWith(wanted) || name.includes(` ${wanted}`);
    })
    .slice(0, MAX_SUGGESTIONS);
}

// Quy tắc khớp tên phải giống `messages/mentions.ts` ở backend.
export function mentionPattern(names: string[]): RegExp | null {
  const escaped = names
    .map((name) => name.normalize("NFC").trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (escaped.length === 0) return null;

  return new RegExp(
    `(?<![\\p{L}\\p{N}_.])@(?:${escaped.join("|")})(?![\\p{L}\\p{N}_])`,
    "giu",
  );
}
