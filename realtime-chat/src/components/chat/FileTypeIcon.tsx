import {
  File,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  Presentation,
  type LucideIcon,
} from "lucide-react";

import { getFileExtension } from "@/lib/files";

/** Icon theo đuôi file. Không dùng emoji làm icon (xem quy ước thiết kế). */
const ICONS: Record<string, LucideIcon> = {
  pdf: FileText,
  doc: FileText,
  docx: FileText,
  txt: FileText,
  xls: FileSpreadsheet,
  xlsx: FileSpreadsheet,
  csv: FileSpreadsheet,
  ppt: Presentation,
  pptx: Presentation,
  zip: FileArchive,
  png: FileImage,
  jpg: FileImage,
  jpeg: FileImage,
  gif: FileImage,
  webp: FileImage,
};

/** Khối giao diện dùng chung (ô soạn tin, dòng tin, danh sách): nhận props như thẻ HTML. */
export function FileTypeIcon({
  fileName,
  className,
}: {
  fileName: string;
  className?: string;
}) {
  const Icon = ICONS[getFileExtension(fileName)] ?? File;

  return <Icon aria-hidden="true" className={className} />;
}
