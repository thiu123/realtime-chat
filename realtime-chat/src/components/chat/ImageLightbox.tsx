"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUiStore } from "@/stores/ui.store";

/**
 * Xem ảnh cỡ lớn trong hộp thoại. Không dùng window.open vì trình duyệt chặn mở ảnh base64 ở tab mới.
 *
 * Cả app chỉ gắn MỘT lightbox (ở app/page.tsx). Nơi nào muốn phóng to ảnh thì gọi
 * `useUiStore.openLightbox(src, mô tả)`, không cần tự đặt lightbox và giữ state mở/đóng.
 */
export function ImageLightbox() {
  const lightbox = useUiStore((state) => state.lightbox);
  const closeLightbox = useUiStore((state) => state.closeLightbox);

  return (
    <Dialog
      open={lightbox !== null}
      onOpenChange={(open) => !open && closeLightbox()}
    >
      <DialogContent className="w-fit max-w-[min(92vw,64rem)] gap-0 p-2 sm:max-w-[min(92vw,64rem)]">
        <DialogTitle className="sr-only">Image</DialogTitle>
        {/* Mô tả ngắn cho trình đọc màn hình, ví dụ "Sent by Lan at 14:05". */}
        <DialogDescription className="sr-only">
          {lightbox?.description}
        </DialogDescription>
        {lightbox && (
          // eslint-disable-next-line @next/next/no-img-element -- ảnh là chuỗi base64 nên next/image không tối ưu được
          <img
            src={lightbox.src}
            alt="Full size"
            className="max-h-[82vh] max-w-full rounded-input object-contain"
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
