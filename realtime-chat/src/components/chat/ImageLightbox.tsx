"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

interface ImageLightboxProps {
  src: string;
  /** Mô tả ngắn cho trình đọc màn hình, ví dụ "Sent by Lan at 14:05". */
  description: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Xem ảnh cỡ lớn trong hộp thoại. Không dùng window.open vì trình duyệt chặn mở ảnh base64 ở tab mới. */
export function ImageLightbox({
  src,
  description,
  open,
  onOpenChange,
}: ImageLightboxProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-fit max-w-[min(92vw,64rem)] gap-0 p-2 sm:max-w-[min(92vw,64rem)]">
        <DialogTitle className="sr-only">Image</DialogTitle>
        <DialogDescription className="sr-only">{description}</DialogDescription>
        {/* eslint-disable-next-line @next/next/no-img-element -- ảnh là chuỗi base64 nên next/image không tối ưu được */}
        <img
          src={src}
          alt="Full size"
          className="max-h-[82vh] max-w-full rounded-input object-contain"
        />
      </DialogContent>
    </Dialog>
  );
}
