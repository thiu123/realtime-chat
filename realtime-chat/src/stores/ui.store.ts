import { create } from "zustand";

interface UiState {
  mobileListOpen: boolean;
  detailsOpen: boolean;
  statusDialogOpen: boolean;
  lightbox: { src: string; description: string } | null;
  pinnedDialogOpen: boolean;
  savedDialogOpen: boolean;
  threadsDialogOpen: boolean;
  blockedDialogOpen: boolean;
  passwordDialogOpen: boolean;
  profileDialogOpen: boolean;
  deleteAccountOpen: boolean;
  createChannelOpen: boolean;
  browseChannelsOpen: boolean;
  addMembersOpen: boolean;
  // Tách khỏi reportTarget để lúc đóng, nội dung không trống đi giữa hiệu ứng mờ dần.
  reportOpen: boolean;
  reportTarget: { userId: string; userName: string; messageId?: string } | null;
  notice: string | null;
  // draftKey: ô soạn nào đang gõ "@" (khung chính hay thread).
  mention: {
    draftKey: string;
    start: number;
    query: string;
    index: number;
  } | null;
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
  setThreadsDialogOpen: (open: boolean) => void;
  setBlockedDialogOpen: (open: boolean) => void;
  setPasswordDialogOpen: (open: boolean) => void;
  setProfileDialogOpen: (open: boolean) => void;
  setDeleteAccountOpen: (open: boolean) => void;
  setCreateChannelOpen: (open: boolean) => void;
  setBrowseChannelsOpen: (open: boolean) => void;
  setAddMembersOpen: (open: boolean) => void;
  openReport: (target: NonNullable<UiState["reportTarget"]>) => void;
  closeReport: () => void;
  showNotice: (text: string) => void;
  clearNotice: () => void;
  setMention: (
    mention: { draftKey: string; start: number; query: string } | null,
  ) => void;
  setMentionIndex: (index: number) => void;
  reset: () => void;
}

const initialState: UiState = {
  mobileListOpen: false,
  detailsOpen: false,
  statusDialogOpen: false,
  lightbox: null,
  pinnedDialogOpen: false,
  savedDialogOpen: false,
  threadsDialogOpen: false,
  blockedDialogOpen: false,
  passwordDialogOpen: false,
  profileDialogOpen: false,
  deleteAccountOpen: false,
  createChannelOpen: false,
  browseChannelsOpen: false,
  addMembersOpen: false,
  reportOpen: false,
  reportTarget: null,
  notice: null,
  mention: null,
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
  setThreadsDialogOpen: (open) => set({ threadsDialogOpen: open }),
  setBlockedDialogOpen: (open) => set({ blockedDialogOpen: open }),
  setPasswordDialogOpen: (open) => set({ passwordDialogOpen: open }),
  setProfileDialogOpen: (open) => set({ profileDialogOpen: open }),
  setDeleteAccountOpen: (open) => set({ deleteAccountOpen: open }),
  setCreateChannelOpen: (open) => set({ createChannelOpen: open }),
  setBrowseChannelsOpen: (open) => set({ browseChannelsOpen: open }),
  setAddMembersOpen: (open) => set({ addMembersOpen: open }),
  openReport: (target) => set({ reportTarget: target, reportOpen: true }),
  closeReport: () => set({ reportOpen: false }),

  showNotice: (text) => set({ notice: text }),
  clearNotice: () => set({ notice: null }),

  setMention: (mention) =>
    set((state) => {
      if (!mention) return { mention: null };

      const same =
        state.mention?.draftKey === mention.draftKey &&
        state.mention.start === mention.start &&
        state.mention.query === mention.query;
      return same ? state : { mention: { ...mention, index: 0 } };
    }),
  setMentionIndex: (index) =>
    set((state) =>
      state.mention ? { mention: { ...state.mention, index } } : state,
    ),

  reset: () => set(initialState),
}));
