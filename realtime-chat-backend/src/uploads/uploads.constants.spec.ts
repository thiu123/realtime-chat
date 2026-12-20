import {
  STORED_FILENAME_PATTERN,
  getExtension,
  isImageExtension,
  isUploadUrl,
} from './uploads.constants';

const UUID = '0f8fad5b-d9cb-469f-a165-70867728950e';

describe('isUploadUrl', () => {
  it.each(['png', 'jpg', 'pdf', 'docx', 'zip'])(
    'nhận đường dẫn do server cấp (.%s)',
    (extension) => {
      expect(isUploadUrl(`/api/uploads/${UUID}.${extension}`)).toBe(true);
    },
  );

  it.each([
    ['base64', 'data:image/png;base64,AAAA'],
    ['địa chỉ ngoài', 'https://evil.example/a.png'],
    ['thoát thư mục', `/api/uploads/../${UUID}.png`],
    ['thoát thư mục sau tiền tố', `/api/uploads/x/../../${UUID}.png`],
    ['đuôi nguy hiểm', `/api/uploads/${UUID}.html`],
    ['đuôi svg', `/api/uploads/${UUID}.svg`],
    ['tên không phải uuid', '/api/uploads/evil.png'],
    ['thiếu đuôi', `/api/uploads/${UUID}`],
    ['đuôi viết hoa', `/api/uploads/${UUID}.PNG`],
    ['rỗng', ''],
    ['không phải chuỗi', 42],
    ['null', null],
  ])('từ chối %s', (_name, value) => {
    expect(isUploadUrl(value)).toBe(false);
  });
});

describe('STORED_FILENAME_PATTERN', () => {
  it('chặn dấu gạch chéo và tên lạ', () => {
    expect(STORED_FILENAME_PATTERN.test(`${UUID}.png`)).toBe(true);
    expect(STORED_FILENAME_PATTERN.test(`../${UUID}.png`)).toBe(false);
    expect(STORED_FILENAME_PATTERN.test(`${UUID}.png/../x`)).toBe(false);
    expect(STORED_FILENAME_PATTERN.test('.env')).toBe(false);
  });
});

describe('getExtension / isImageExtension', () => {
  it('lấy đuôi viết thường', () => {
    expect(getExtension('Báo cáo.PDF')).toBe('pdf');
    expect(getExtension('a.tar.zip')).toBe('zip');
    expect(getExtension('khong-co-duoi')).toBe('');
  });

  it('chỉ ảnh mới là ảnh', () => {
    expect(isImageExtension('png')).toBe(true);
    expect(isImageExtension('pdf')).toBe(false);
    expect(isImageExtension('svg')).toBe(false);
  });
});
