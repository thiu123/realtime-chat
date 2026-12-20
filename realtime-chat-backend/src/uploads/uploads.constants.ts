import { join } from 'node:path';

/** Mỗi tệp tối đa 10 MB. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * Chỉ nhận những đuôi tệp này (danh sách ĐƯỢC PHÉP, không phải danh sách bị cấm).
 *
 * Cố ý không có html, svg, js...: những loại đó chạy được script khi trình duyệt mở
 * trực tiếp, nên cho upload rồi phát lại từ cùng một domain với API là mở đường cho XSS.
 */
export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp'] as const;
export const DOCUMENT_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'csv',
  'zip',
] as const;
export const ALLOWED_EXTENSIONS: readonly string[] = [
  ...IMAGE_EXTENSIONS,
  ...DOCUMENT_EXTENSIONS,
];

/** Đường dẫn công khai của một tệp đã upload: `${UPLOAD_URL_PREFIX}<uuid>.<đuôi>`. */
export const UPLOAD_URL_PREFIX = '/api/uploads/';

/** Tên tệp trên đĩa: uuid v4 + đuôi. Dùng để chặn tên lạ như `../.env` trước khi đọc tệp. */
export const STORED_FILENAME_PATTERN = new RegExp(
  `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(${ALLOWED_EXTENSIONS.join('|')})$`,
);

/** Thư mục lưu tệp: `UPLOAD_DIR` trong .env, mặc định `./uploads` cạnh nơi chạy server. */
export function getUploadDir() {
  return process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
}

/** Đuôi tệp viết thường, không có dấu chấm; chuỗi rỗng nếu tên không có đuôi. */
export function getExtension(filename: string) {
  const dot = filename.lastIndexOf('.');

  return dot === -1 ? '' : filename.slice(dot + 1).toLowerCase();
}

export function isImageExtension(extension: string) {
  return (IMAGE_EXTENSIONS as readonly string[]).includes(extension);
}

/**
 * `value` có đúng là đường dẫn do UploadsController cấp không?
 * Dùng khi nhận tin nhắn qua WebSocket (không qua ValidationPipe): không kiểm tra thì
 * client gửi được `imageUrl`/`fileUrl` trỏ tới trang web bên ngoài hoặc đường dẫn tuỳ ý.
 */
export function isUploadUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith(UPLOAD_URL_PREFIX) &&
    STORED_FILENAME_PATTERN.test(value.slice(UPLOAD_URL_PREFIX.length))
  );
}
