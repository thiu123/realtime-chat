/** Dài tối đa bao nhiêu (tính theo đơn vị UTF-16 của JS), khớp cột `emoji` varchar(16). */
const MAX_EMOJI_LENGTH = 16;

/**
 * Có ít nhất một ký tự emoji: hình emoji thường, cờ quốc gia (hai ký tự vùng), hoặc phím số
 * kiểu 1️⃣ (có ký tự \u20E3). Chỉ có chữ hay số thường thì KHÔNG khớp.
 */
const EMOJI_PATTERN =
  /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u;

/** Công cụ tách chuỗi thành các "ký tự nhìn thấy" (grapheme), ví dụ 👨‍👩‍👧 là MỘT ký tự dù gồm nhiều mã. */
const graphemes = new Intl.Segmenter();

/**
 * Kiểm tra giá trị client gửi lên có phải đúng MỘT emoji hay không.
 *
 * Phải kiểm tra vì reaction đi qua WebSocket (không có ValidationPipe), và nếu không chặn thì ai đó
 * có thể "thả reaction" bằng cả một câu chữ, lấp đầy dòng reaction của tin nhắn.
 */
export function isValidReactionEmoji(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length === 0 || value.length > MAX_EMOJI_LENGTH) return false;
  if (!EMOJI_PATTERN.test(value)) return false;

  // Đúng một ký tự nhìn thấy: "👍👍" hay "👍abc" đều bị từ chối.
  return [...graphemes.segment(value)].length === 1;
}
