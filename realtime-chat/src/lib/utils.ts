import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Ghép trạng thái cá nhân thành một dòng, ví dụ "🌴 On vacation". Chưa đặt thì trả về chuỗi rỗng. */
export function formatStatus(user?: {
  statusEmoji?: string;
  statusText?: string;
} | null): string {
  return `${user?.statusEmoji ?? ""} ${user?.statusText ?? ""}`.trim();
}
