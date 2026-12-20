import { create } from "zustand";

/**
 * Trạng thái bố cục của màn hình chat: panel nào đang mở, ảnh nào đang phóng to...
 *
 * Tách khỏi chat.store vì đây không phải dữ liệu chat, chỉ là "giao diện đang hiện gì".
 * Để ở store thay vì useState trong page.tsx: component nào cần mở/đóng thì tự gọi,
 * không phải nhận hàm onClose/onToggle chuyền qua nhiều tầng props.
 */

interface UiState {
  /** Màn hình nhỏ (dưới 64rem): đang hiện danh sách chat thay cho khung chat. */
  mobileListOpen: boolean;
  /** Panel thông tin người đang chat cùng (cột phải). */
  detailsOpen: boolean;
  /** Hộp thoại đặt trạng thái cá nhân. */
  statusDialogOpen: boolean;
  /** Ảnh đang được phóng to. `null` là không mở. Cả app chỉ có một lightbox. */
  lightbox: { src: string; description: string } | null;
  /** Hộp thoại tin đã ghim của đoạn chat đang mở. */
  pinnedDialogOpen: boolean;
  /** Hộp thoại "Saved items" (tin đã lưu để xem sau). */
  savedDialogOpen: boolean;
  /** Hộp thoại danh sách người đã chặn. */
  blockedDialogOpen: boolean;
  /** Hộp thoại đổi mật khẩu. */
  passwordDialogOpen: boolean;
  /** Hộp thoại báo cáo đang mở. Tách khỏi `reportTarget` để lúc đóng, nội dung không trống đi giữa hiệu ứng mờ dần. */
  reportOpen: boolean;
  /**
   * Người (và tin, nếu báo cáo từ một tin nhắn cụ thể) đang được báo cáo. `messageId` giúp người
   * kiểm duyệt biết tin nào. Không xoá khi đóng hộp thoại, lần mở sau sẽ ghi đè.
   */
  reportTarget: { userId: string; userName: string; messageId?: string } | null;
  /** Thông báo nhẹ ở đầu khung chat (ghim lỗi, không tìm thấy tin...). null là không có. */
  notice: string | null;
}

interface UiActions {
  setMobileListOpen: (open: boolean) => void;
  toggleMobileList: () => void;
  setDetailsOpen: (open: boolean) => void;
  toggleDetails: () => void;
  setStatusDialogOpen: (open: boolean) => void;
  openLightbox: (src: string, description: string) => void;
  closeLightbox: () => void;
  setPinnedDialogOpen: (open: boolean) => void;
  setSavedDialogOpen: (open: boolean) => void;
  setBlockedDialogOpen: (open: boolean) => void;
  setPasswordDialogOpen: (open: boolean) => void;
  openReport: (target: NonNullable<UiState["reportTarget"]>) => void;
  closeReport: () => void;
  showNotice: (text: string) => void;
  clearNotice: () => void;
  /** Đóng hết, gọi khi đăng xuất. */
  reset: () => void;
}

const initialState: UiState = {
  mobileListOpen: false,
  detailsOpen: false,
  statusDialogOpen: false,
  lightbox: null,
  pinnedDialogOpen: false,
  savedDialogOpen: false,
  blockedDialogOpen: false,
  passwordDialogOpen: false,
  reportOpen: false,
  reportTarget: null,
  notice: null,
};

export const useUiStore = create<UiState & UiActions>((set) => ({
  ...initialState,

  setMobileListOpen: (open) => set({ mobileListOpen: open }),
  toggleMobileList: () =>
    set((state) => ({ mobileListOpen: !state.mobileListOpen })),

  setDetailsOpen: (open) => set({ detailsOpen: open }),
  toggleDetails: () => set((state) => ({ detailsOpen: !state.detailsOpen })),

  setStatusDialogOpen: (open) => set({ statusDialogOpen: open }),

  openLightbox: (src, description) => set({ lightbox: { src, description } }),
  closeLightbox: () => set({ lightbox: null }),

  setPinnedDialogOpen: (open) => set({ pinnedDialogOpen: open }),
  setSavedDialogOpen: (open) => set({ savedDialogOpen: open }),
  setBlockedDialogOpen: (open) => set({ blockedDialogOpen: open }),
  setPasswordDialogOpen: (open) => set({ passwordDialogOpen: open }),
  openReport: (target) => set({ reportTarget: target, reportOpen: true }),
  closeReport: () => set({ reportOpen: false }),

  showNotice: (text) => set({ notice: text }),
  clearNotice: () => set({ notice: null }),

  reset: () => set(initialState),
}));
