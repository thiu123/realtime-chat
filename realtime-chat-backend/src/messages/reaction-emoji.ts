// Khớp cột emoji varchar(16).
const MAX_EMOJI_LENGTH = 16;

const EMOJI_PATTERN =
  /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;

const graphemes = new Intl.Segmenter();

// Reaction đi qua WebSocket (không có ValidationPipe) nên phải tự chặn chuỗi dài, tránh ai đó thả cả câu chữ.
export function isValidReactionEmoji(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length === 0 || value.length > MAX_EMOJI_LENGTH) return false;
  if (!EMOJI_PATTERN.test(value)) return false;

  return [...graphemes.segment(value)].length === 1;
}
