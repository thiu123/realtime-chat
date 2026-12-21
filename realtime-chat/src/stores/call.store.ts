import { create } from "zustand";

export interface CallPeer {
  id: string;
  name: string;
  avatar: string;
}

export interface ActiveCall {
  // Rỗng cho tới khi server trả lời lời mời (người gọi).
  callId: string;
  conversationId: string;
  peer: CallPeer;
  video: boolean;
  direction: "outgoing" | "incoming";
  status: "ringing" | "connecting" | "active";
  connectedAt?: number;
}

interface CallState {
  call: ActiveCall | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  micMuted: boolean;
  cameraOff: boolean;
}

interface CallActions {
  startSession: (call: ActiveCall) => void;
  patchCall: (patch: Partial<ActiveCall>) => void;
  setLocalStream: (stream: MediaStream | null) => void;
  setRemoteStream: (stream: MediaStream | null) => void;
  setMicMuted: (muted: boolean) => void;
  setCameraOff: (off: boolean) => void;
  reset: () => void;
}

const initialState: CallState = {
  call: null,
  localStream: null,
  remoteStream: null,
  micMuted: false,
  cameraOff: false,
};

export const useCallStore = create<CallState & CallActions>((set) => ({
  ...initialState,

  startSession: (call) => set({ ...initialState, call }),

  patchCall: (patch) =>
    set((state) => (state.call ? { call: { ...state.call, ...patch } } : state)),

  setLocalStream: (stream) => set({ localStream: stream }),
  setRemoteStream: (stream) => set({ remoteStream: stream }),
  setMicMuted: (muted) => set({ micMuted: muted }),
  setCameraOff: (off) => set({ cameraOff: off }),

  reset: () => set(initialState),
}));
