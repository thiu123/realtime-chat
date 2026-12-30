const AVATAR_SIZE = 256;

// Cắt vuông và thu nhỏ trước khi tải lên, vì avatar hiện ở mọi dòng tin mà ảnh gốc có thể nặng vài MB.
export async function shrinkAvatar(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("That file isn’t an image we can read.");
  }

  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  canvas
    .getContext("2d")
    ?.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      AVATAR_SIZE,
      AVATAR_SIZE,
    );
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!blob) throw new Error("Couldn’t process that image.");

  return new File([blob], "avatar.png", { type: "image/png" });
}

// Khớp giới hạn của backend; kiểm tra trước ở client để khỏi tải lên rồi mới bị từ chối.
export const MAX_UPLOAD_SIZE = 10 * 1024 * 1024; // 10 MB

const IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp"];
const DOCUMENT_EXTENSIONS = [
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "txt",
  "csv",
  "zip",
];

export const ALLOWED_UPLOAD_EXTENSIONS = [
  ...IMAGE_EXTENSIONS,
  ...DOCUMENT_EXTENSIONS,
];

export const UPLOAD_ACCEPT = ALLOWED_UPLOAD_EXTENSIONS.map(
  (extension) => `.${extension}`,
).join(",");

export const IMAGE_ACCEPT = IMAGE_EXTENSIONS.map(
  (extension) => `.${extension}`,
).join(",");

export function getFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot + 1).toLowerCase();
}

export function isImageFileName(fileName: string): boolean {
  return IMAGE_EXTENSIONS.includes(getFileExtension(fileName));
}

// Word/Excel copy chữ kèm cả ảnh chụp của nó: khi đó người dùng muốn dán chữ, không phải ảnh.
export function getPastedFiles(data: DataTransfer): File[] {
  const isRichText =
    data.types.includes("text/html") && data.getData("text/plain") !== "";
  return isRichText ? [] : [...data.files];
}

// Server vẫn kiểm tra lại; client chỉ để báo lỗi sớm.
export function validateUpload(file: File): string | null {
  const extension = getFileExtension(file.name);

  if (!ALLOWED_UPLOAD_EXTENSIONS.includes(extension)) {
    return `.${extension || "?"} files can’t be attached. Allowed: ${ALLOWED_UPLOAD_EXTENSIONS.join(", ")}.`;
  }

  if (file.size > MAX_UPLOAD_SIZE) {
    return `That file is over ${formatFileSize(MAX_UPLOAD_SIZE)}. Pick a smaller one.`;
  }

  if (file.size === 0) {
    return "That file is empty.";
  }

  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getApiOrigin(): string | null {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL ?? "").origin;
  } catch {
    return null;
  }
}

// Đường dẫn tương đối ("/api/uploads/x.png") phải nối origin API, nếu không trình duyệt hiểu là của frontend (cổng 3000).
export function resolveFileUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("data:") || url.startsWith("http")) return url;
  if (url.startsWith("/")) {
    const origin = getApiOrigin();
    return origin ? `${origin}${url}` : url;
  }
  return url;
}
