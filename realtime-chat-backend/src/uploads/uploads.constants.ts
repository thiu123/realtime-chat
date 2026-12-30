import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

// Cố ý không có html/svg/js: tệp được phát lại cùng domain với API nên sẽ thành lỗ hổng XSS.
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

export const UPLOAD_URL_PREFIX = '/api/uploads/';

// Chặn tên lạ như `../.env` trước khi đọc đĩa.
export const STORED_FILENAME_PATTERN = new RegExp(
  `^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(${ALLOWED_EXTENSIONS.join('|')})$`,
);

export function getUploadDir() {
  return process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
}

export function getExtension(filename: string) {
  const dot = filename.lastIndexOf('.');

  return dot === -1 ? '' : filename.slice(dot + 1).toLowerCase();
}

export function isImageExtension(extension: string) {
  return (IMAGE_EXTENSIONS as readonly string[]).includes(extension);
}

// Dùng cho tin nhắn qua WebSocket (không qua ValidationPipe): chặn imageUrl/fileUrl trỏ ra ngoài.
export function isUploadUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith(UPLOAD_URL_PREFIX) &&
    STORED_FILENAME_PATTERN.test(value.slice(UPLOAD_URL_PREFIX.length))
  );
}

// Trả null nếu không phải ảnh base64 thuộc loại được phép.
export async function saveBase64Image(dataUrl: string) {
  const match = /^data:image\/([a-z]+);base64,(.+)$/s.exec(dataUrl);
  if (!match || !isImageExtension(match[1])) {
    return null;
  }

  const filename = `${randomUUID()}.${match[1]}`;
  await mkdir(getUploadDir(), { recursive: true });
  await writeFile(
    join(getUploadDir(), filename),
    Buffer.from(match[2], 'base64'),
  );

  return `${UPLOAD_URL_PREFIX}${filename}`;
}
