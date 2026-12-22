const CODE = /```[\s\S]*?```|`[^`\n]+`/g;

const normalize = (text: string) => text.normalize('NFC').toLowerCase();

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function findMentionedUserIds(
  content: string,
  members: { id: string; name: string }[],
): string[] {
  const idsByName = new Map<string, string[]>();
  for (const { id, name } of members) {
    const key = normalize(name).trim();
    if (key) idsByName.set(key, [...(idsByName.get(key) ?? []), id]);
  }

  // Tên dài xét trước và xoá khỏi chuỗi, để "@an nguyễn" không bị tính thêm cho người tên "an".
  const names = [...idsByName.keys()].sort((a, b) => b.length - a.length);
  let rest = normalize(content).replace(CODE, ' ');
  const found: string[] = [];

  for (const name of names) {
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{N}_.])@${escapeRegExp(name)}(?![\\p{L}\\p{N}_])`,
      'gu',
    );
    const next = rest.replace(pattern, ' ');
    if (next !== rest) found.push(...(idsByName.get(name) ?? []));
    rest = next;
  }

  return found;
}
