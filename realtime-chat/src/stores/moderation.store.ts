import { create } from "zustand";

import type { User } from "@/types/chat";

interface ModerationState {
  blockedUsers: User[];
}

interface ModerationActions {
  setBlockedUsers: (users: User[]) => void;
  addBlockedUser: (user: User) => void;
  removeBlockedUser: (userId: string) => void;
  reset: () => void;
}

export const useModerationStore = create<ModerationState & ModerationActions>(
  (set) => ({
    blockedUsers: [],

    setBlockedUsers: (users) => set({ blockedUsers: users }),

    addBlockedUser: (user) =>
      set((state) => ({
        blockedUsers: [
          user,
          ...state.blockedUsers.filter((existing) => existing.id !== user.id),
        ],
      })),

    removeBlockedUser: (userId) =>
      set((state) => ({
        blockedUsers: state.blockedUsers.filter((user) => user.id !== userId),
      })),

    reset: () => set({ blockedUsers: [] }),
  }),
);

export const selectIsBlocked = (userId: string | undefined) => (
  state: ModerationState,
) => Boolean(userId) && state.blockedUsers.some((user) => user.id === userId);
