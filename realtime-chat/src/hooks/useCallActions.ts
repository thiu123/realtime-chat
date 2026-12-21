import { isUserLookingAtApp, showMessageNotification } from "@/lib/notifications";
import { startRingtone } from "@/lib/ringtone";
import { describeMediaError, getIceServers, getLocalMedia } from "@/lib/webrtc";
import { chatSocket } from "@/services/socket.service";
import { useCallStore } from "@/stores/call.store";
import { useChatStore } from "@/stores/chat.store";
import { useNotificationStore } from "@/stores/notification.store";
import { useUiStore } from "@/stores/ui.store";
import type {
  ApiIncomingCall,
  CallEndReason,
  CallSignalData,
} from "@/types/api";

// Chỉ có một cuộc gọi tại một thời điểm nên kết nối WebRTC giữ ở biến module, không cần đưa vào store.
let peerConnection: RTCPeerConnection | null = null;
let pendingCandidates: RTCIceCandidateInit[] = [];
let stopRingtone: (() => void) | null = null;
// Tăng mỗi lần bắt đầu hoặc dọn cuộc gọi: các bước bất đồng bộ đang chờ so với số này để biết mình đã bị huỷ.
let session = 0;

const currentCall = () => useCallStore.getState().call;

const notify = (text: string) => useUiStore.getState().showNotice(text);

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Couldn’t start the call.";

function releaseResources() {
  stopRingtone?.();
  stopRingtone = null;

  if (peerConnection) {
    peerConnection.onicecandidate = null;
    peerConnection.ontrack = null;
    peerConnection.onconnectionstatechange = null;
    peerConnection.close();
    peerConnection = null;
  }
  pendingCandidates = [];

  useCallStore
    .getState()
    .localStream?.getTracks()
    .forEach((track) => track.stop());
}

function cleanup() {
  session++;
  releaseResources();
  useCallStore.getState().reset();
}

function sendSignal(callId: string, data: CallSignalData) {
  chatSocket.callSignal({ callId, data }).catch((error: unknown) => {
    console.error("Không gửi được tín hiệu cuộc gọi:", error);
  });
}

function createPeerConnection(callId: string, localStream: MediaStream) {
  const connection = new RTCPeerConnection({ iceServers: getIceServers() });

  connection.onicecandidate = ({ candidate }) => {
    if (candidate) sendSignal(callId, { candidate: candidate.toJSON() });
  };

  connection.ontrack = ({ streams }) => {
    if (streams[0]) useCallStore.getState().setRemoteStream(streams[0]);
  };

  connection.onconnectionstatechange = () => {
    if (connection.connectionState === "connected") {
      if (currentCall()?.status !== "active") {
        useCallStore
          .getState()
          .patchCall({ status: "active", connectedAt: Date.now() });
      }
    } else if (connection.connectionState === "failed") {
      notify("The call lost its connection.");
      endCall();
    }
  };

  localStream
    .getTracks()
    .forEach((track) => connection.addTrack(track, localStream));

  peerConnection = connection;

  return connection;
}

export async function startCall(video: boolean) {
  if (currentCall()) return;

  const conversation = useChatStore.getState().activeConversation();
  const other = conversation?.user;
  if (!conversation || !other) return;

  const mySession = ++session;
  const isCancelled = () => mySession !== session;

  useCallStore.getState().startSession({
    callId: "",
    conversationId: conversation.id,
    peer: { id: other.id, name: other.name, avatar: other.avatar },
    video,
    direction: "outgoing",
    status: "ringing",
  });

  let stream: MediaStream;
  try {
    stream = await getLocalMedia(video);
  } catch (error) {
    if (!isCancelled()) {
      cleanup();
      notify(describeMediaError(error, video));
    }
    return;
  }

  if (isCancelled()) {
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  useCallStore.getState().setLocalStream(stream);

  try {
    const { callId } = await chatSocket.callInvite({
      conversationId: conversation.id,
      video,
    });

    // Bấm huỷ trong lúc chờ server: tin báo huỷ chưa có callId để gửi, nên gửi bù ở đây.
    if (isCancelled()) {
      chatSocket.callEnd({ callId }).catch(() => {});
      return;
    }
    useCallStore.getState().patchCall({ callId });
  } catch (error) {
    if (!isCancelled()) {
      cleanup();
      notify(errorText(error));
    }
  }
}

export async function acceptCall() {
  const call = currentCall();
  if (!call || call.direction !== "incoming" || call.status !== "ringing") {
    return;
  }

  stopRingtone?.();
  stopRingtone = null;

  const mySession = session;
  useCallStore.getState().patchCall({ status: "connecting" });

  let stream: MediaStream;
  try {
    stream = await getLocalMedia(call.video);
  } catch (error) {
    if (mySession === session) {
      chatSocket.callEnd({ callId: call.callId }).catch(() => {});
      cleanup();
      notify(describeMediaError(error, call.video));
    }
    return;
  }

  if (mySession !== session) {
    stream.getTracks().forEach((track) => track.stop());
    return;
  }
  useCallStore.getState().setLocalStream(stream);

  // Tạo kết nối TRƯỚC khi báo nghe máy: offer của người gọi chỉ được gửi sau đó.
  createPeerConnection(call.callId, stream);

  try {
    await chatSocket.callAccept({ callId: call.callId });
  } catch (error) {
    if (mySession === session) {
      cleanup();
      notify(errorText(error));
    }
  }
}

// Huỷ khi đang gọi, từ chối khi có cuộc gọi đến và cúp máy khi đang nói chuyện đều là hàm này.
export function endCall() {
  const call = currentCall();
  if (!call) return;

  if (call.callId) {
    chatSocket.callEnd({ callId: call.callId }).catch(() => {});
  }
  cleanup();
}

// Dùng khi mất kết nối socket: server đã tự gỡ cuộc gọi nên chỉ cần dọn phía mình.
export function abandonCall(notice?: string) {
  if (!currentCall()) return;

  cleanup();
  if (notice) notify(notice);
}

export function toggleMic() {
  const { localStream, micMuted, setMicMuted } = useCallStore.getState();
  const muted = !micMuted;

  localStream?.getAudioTracks().forEach((track) => {
    track.enabled = !muted;
  });
  setMicMuted(muted);
}

export function toggleCamera() {
  const { localStream, cameraOff, setCameraOff } = useCallStore.getState();
  const off = !cameraOff;

  localStream?.getVideoTracks().forEach((track) => {
    track.enabled = !off;
  });
  setCameraOff(off);
}

export function handleIncomingCall(payload: ApiIncomingCall) {
  // Đang bận (trạng thái cũ còn sót): từ chối luôn thay vì để người gọi chờ hết giờ.
  if (currentCall()) {
    chatSocket.callEnd({ callId: payload.callId }).catch(() => {});
    return;
  }

  const { caller, video } = payload;

  useCallStore.getState().startSession({
    callId: payload.callId,
    conversationId: payload.conversationId,
    peer: { id: caller.id, name: caller.name, avatar: caller.avatar ?? "" },
    video,
    direction: "incoming",
    status: "ringing",
  });

  const { soundEnabled, desktopEnabled } = useNotificationStore.getState();

  if (soundEnabled) stopRingtone = startRingtone();

  if (desktopEnabled && !isUserLookingAtApp()) {
    showMessageNotification({
      title: caller.name,
      body: video ? "Incoming video call" : "Incoming voice call",
      conversationId: payload.conversationId,
      onClick: () => {},
    });
  }
}

// Người kia đã nghe máy: người gọi tạo offer và gửi đi.
export async function handleCallAccepted({ callId }: { callId: string }) {
  const call = currentCall();
  const stream = useCallStore.getState().localStream;
  if (!call || call.callId !== callId || call.direction !== "outgoing" || !stream) {
    return;
  }

  const mySession = session;
  useCallStore.getState().patchCall({ status: "connecting" });

  const connection = createPeerConnection(callId, stream);
  try {
    const offer = await connection.createOffer();
    await connection.setLocalDescription(offer);

    if (mySession !== session) return;
    sendSignal(callId, { type: "offer", sdp: offer.sdp ?? "" });
  } catch (error) {
    console.error("Không tạo được offer:", error);
    if (mySession === session) {
      notify("Couldn’t connect the call.");
      endCall();
    }
  }
}

export async function handleCallSignal({
  callId,
  data,
}: {
  callId: string;
  data: CallSignalData;
}) {
  const call = currentCall();
  const connection = peerConnection;
  if (!call || call.callId !== callId || !connection) return;

  const mySession = session;

  try {
    if ("candidate" in data) {
      // Candidate có thể tới trước khi setRemoteDescription xong; giữ lại rồi thêm sau.
      if (connection.remoteDescription) {
        await connection.addIceCandidate(data.candidate);
      } else {
        pendingCandidates.push(data.candidate);
      }
      return;
    }

    const expected = call.direction === "incoming" ? "offer" : "answer";
    if (data.type !== expected) return;

    await connection.setRemoteDescription({ type: data.type, sdp: data.sdp });

    for (const candidate of pendingCandidates.splice(0)) {
      await connection.addIceCandidate(candidate);
    }

    if (data.type === "offer") {
      const answer = await connection.createAnswer();
      await connection.setLocalDescription(answer);

      if (mySession !== session) return;
      sendSignal(callId, { type: "answer", sdp: answer.sdp ?? "" });
    }
  } catch (error) {
    console.error("Lỗi xử lý tín hiệu cuộc gọi:", error);
  }
}

export function handleCallEnded({
  callId,
  reason,
}: {
  callId: string;
  reason: CallEndReason;
}) {
  const call = currentCall();
  if (!call || call.callId !== callId) return;

  cleanup();

  const { name } = call.peer;
  const outgoing = call.direction === "outgoing";

  if (reason === "rejected" && outgoing) {
    notify(`${name} declined the call.`);
  } else if (reason === "missed") {
    notify(outgoing ? `${name} didn’t answer.` : `Missed call from ${name}.`);
  } else if (reason === "cancelled") {
    notify(`Missed call from ${name}.`);
  } else if (reason === "disconnected") {
    notify("The call ended because the connection was lost.");
  }
}

// Tab khác của mình đã nghe máy: chỉ tắt chuông ở tab này, không báo gì.
export function handleCallAnsweredElsewhere({ callId }: { callId: string }) {
  const call = currentCall();
  if (call?.callId === callId && call.status === "ringing") cleanup();
}
