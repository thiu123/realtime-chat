import { isValidReactionEmoji } from './reaction-emoji';

describe('isValidReactionEmoji', () => {
  it.each([
    ['emoji thường', '👍'],
    ['emoji có biến thể hiển thị', '❤️'],
    ['emoji có màu da', '👍🏽'],
    ['emoji ghép bằng ZWJ (cả gia đình là MỘT ký tự)', '👨‍👩‍👧‍👦'],
    ['cờ quốc gia', '🇻🇳'],
    ['phím số', '1️⃣'],
  ])('chấp nhận %s', (_name, value) => {
    expect(isValidReactionEmoji(value)).toBe(true);
  });

  it.each([
    ['chuỗi rỗng', ''],
    ['chữ thường', 'a'],
    ['một câu', 'hello'],
    ['số thường', '1'],
    ['hai emoji', '👍👍'],
    ['emoji kèm chữ', '👍abc'],
    ['quá dài', '😀'.repeat(9)],
    ['không phải chuỗi (số)', 42],
    ['không phải chuỗi (null)', null],
    ['không phải chuỗi (undefined)', undefined],
    ['không phải chuỗi (object)', { emoji: '👍' }],
  ])('từ chối %s', (_name, value) => {
    expect(isValidReactionEmoji(value)).toBe(false);
  });
});
