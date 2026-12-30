"use client";

import { useEffect, useEffectEvent, useState } from "react";

// Kéo ảnh có sẵn trên trang web cũng mang "Files", nhưng kèm "text/html"; file từ máy thì không.
const isFileDrag = (event: DragEvent): boolean => {
  const types = event.dataTransfer?.types ?? [];
  return types.includes("Files") && !types.includes("text/html");
};

export const THREAD_PANEL_ID = "thread-panel";

// Hai ô soạn có thể cùng hiện: thả trong panel thread thì vào thread, chỗ khác thì vào khung chính.
const isOverThread = (event: DragEvent): boolean =>
  event.target instanceof Element &&
  event.target.closest(`#${THREAD_PANEL_ID}`) !== null;

// Nghe trên cả cửa sổ: thả trượt ra ngoài ô soạn thì trình duyệt sẽ mở file và rời khỏi app.
export function useFileDrop(
  inThread: boolean,
  onFiles: (files: File[]) => void,
): boolean {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = useEffectEvent((files: File[]) => {
    if (files.length > 0) onFiles(files);
  });

  useEffect(() => {
    const onDragOver = (event: DragEvent) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      setIsDragging(isOverThread(event) === inThread);
    };

    const onDragLeave = (event: DragEvent) => {
      // relatedTarget null nghĩa là con trỏ đã ra khỏi cửa sổ.
      if (!event.relatedTarget) setIsDragging(false);
    };

    const onDrop = (event: DragEvent) => {
      setIsDragging(false);
      if (!isFileDrag(event)) return;
      event.preventDefault();
      if (isOverThread(event) !== inThread) return;
      handleDrop([...(event.dataTransfer?.files ?? [])]);
    };

    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);

    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [inThread]);

  return isDragging;
}
