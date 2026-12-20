/** Đọc file ảnh thành chuỗi base64 dạng "data:image/png;base64,...". Chỉ còn dùng cho ảnh đại diện. */
export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
    reader.readAsDataURL(file);
  });
}

/** Giới hạn của backend cho POST /uploads. Kiểm tra trước ở client để khỏi tải lên rồi mới bị từ chối. */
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

/** Các đuôi file backend chấp nhận (khớp danh sách ở backend). */
export const ALLOWED_UPLOAD_EXTENSIONS = [
  ...IMAGE_EXTENSIONS,
  ...DOCUMENT_EXTENSIONS,
];

/** Giá trị cho thuộc tính `accept` của <input type="file">, ví dụ ".png,.jpg,.pdf". */
export const UPLOAD_ACCEPT = ALLOWED_UPLOAD_EXTENSIONS.map(
  (extension) => `.${extension}`,
).join(",");

/** Giá trị `accept` chỉ gồm ảnh, cho nút "Attach an image". */
export const IMAGE_ACCEPT = IMAGE_EXTENSIONS.map(
  (extension) => `.${extension}`,
).join(",");

/** Đuôi file viết thường, không có dấu chấm ("" nếu không có đuôi). */
export function getFileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot + 1).toLowerCase();
}

export function isImageFileName(fileName: string): boolean {
  return IMAGE_EXTENSIONS.includes(getFileExtension(fileName));
}

/**
 * Kiểm tra một file trước khi tải lên. Trả về câu báo lỗi, hoặc null nếu hợp lệ.
 * Server vẫn kiểm tra lại (client chỉ là để báo lỗi sớm, không phải hàng rào bảo vệ).
 */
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

/** Dung lượng dễ đọc: "850 B", "12.4 KB", "3.1 MB". */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Gốc (origin) của API, ví dụ "http://localhost:5000". Null nếu chưa cấu hình hoặc cấu hình sai. */
function getApiOrigin(): string | null {
  try {
    return new URL(process.env.NEXT_PUBLIC_API_URL ?? "").origin;
  } catch {
    return null;
  }
}

/**
 * Đổi đường dẫn file mà backend trả về thành URL dùng được trong <img src> / <a href>.
 *
 * - "data:..." (ảnh base64 của tin cũ) và "http..." (đã đầy đủ): giữ nguyên.
 * - "/api/uploads/x.png": nối với origin của API, vì trình duyệt sẽ hiểu đường dẫn tương đối
 *   là của frontend (cổng 3000) chứ không phải của backend (cổng 5000).
 */
export function resolveFileUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("data:") || url.startsWith("http")) return url;
  if (url.startsWith("/")) {
    const origin = getApiOrigin();
    return origin ? `${origin}${url}` : url;
  }
  return url;
}
