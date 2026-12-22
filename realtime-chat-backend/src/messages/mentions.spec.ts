import { findMentionedUserIds } from './mentions';

const members = [
  { id: 'an', name: 'An' },
  { id: 'an-nguyen', name: 'An Nguyễn' },
  { id: 'binh', name: 'Bình' },
];

describe('findMentionedUserIds', () => {
  const find = (content: string) => findMentionedUserIds(content, members);

  it('tìm được người được nhắc, không phân biệt hoa thường', () => {
    expect(find('chào @BÌNH, khoẻ không?')).toEqual(['binh']);
  });

  it('ưu tiên tên dài hơn', () => {
    expect(find('@An Nguyễn xem giúp')).toEqual(['an-nguyen']);
    expect(find('@An Nguyễn và @An')).toEqual(['an-nguyen', 'an']);
  });

  it('nhận cả tiếng Việt gõ dạng tổ hợp (NFD)', () => {
    expect(find('@Bình'.normalize('NFD'))).toEqual(['binh']);
  });

  it('bỏ qua email, tên dính chữ khác và chữ trong khối code', () => {
    expect(find('mail@an.com @Anh `@An` ```\n@Bình\n```')).toEqual([]);
  });

  it('người trùng tên thì nhắc cả hai', () => {
    const twins = [
      { id: '1', name: 'Hà' },
      { id: '2', name: 'Hà' },
    ];

    expect(findMentionedUserIds('@Hà ơi', twins)).toEqual(['1', '2']);
  });
});
