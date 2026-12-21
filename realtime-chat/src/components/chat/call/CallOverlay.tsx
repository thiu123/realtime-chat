"use client";

import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { ChatAvatar } from "@/components/chat/shared/ChatAvatar";
import { Button } from "@/components/ui/button";
import {
  acceptCall,
  endCall,
  toggleCamera,
  toggleMic,
} from "@/hooks/useCallActions";
import { cn } from "@/lib/utils";
import { type ActiveCall, useCallStore } from "@/stores/call.store";

const CONTROL_CLASS =
  "size-12 rounded-full bg-white/15 text-white hover:bg-white/25 hover:text-white [@media(pointer:coarse)]:size-14";

function useAttachStream(
  ref: React.RefObject<HTMLVideoElement | null>,
  stream: MediaStream | null,
) {
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [ref, stream]);
}

function ElapsedTime() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    );

    return () => clearInterval(timer);
  }, []);

  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, "0");

  return <span className="fig">{`${minutes}:${rest}`}</span>;
}

function getStatusText(call: ActiveCall): string | null {
  if (call.status === "connecting") return "Connecting…";
  if (call.status === "active") return null;

  if (call.direction === "outgoing") {
    return call.callId ? "Ringing…" : "Calling…";
  }

  return call.video ? "Incoming video call" : "Incoming voice call";
}

function CallPanel({ call }: { call: ActiveCall }) {
  const localStream = useCallStore((state) => state.localStream);
  const remoteStream = useCallStore((state) => state.remoteStream);
  const micMuted = useCallStore((state) => state.micMuted);
  const cameraOff = useCallStore((state) => state.cameraOff);

  const panelRef = useRef<HTMLDivElement>(null);
  const remoteRef = useRef<HTMLVideoElement>(null);
  const localRef = useRef<HTMLVideoElement>(null);

  useAttachStream(remoteRef, remoteStream);
  useAttachStream(localRef, localStream);

  // Đưa focus vào hộp thoại nhưng KHÔNG vào nút nào: đang gõ dở mà bấm Enter thì không được vô tình nghe máy hay từ chối.
  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  const isIncomingRinging =
    call.direction === "incoming" && call.status === "ringing";
  const showRemoteVideo =
    call.video && call.status === "active" && remoteStream !== null;
  const statusText = getStatusText(call);
  const kind = call.video ? "video" : "voice";

  return (
    <div className="fixed inset-0 z-[var(--z-toast)] flex items-center justify-center bg-scrim p-4">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={`${call.video ? "Video" : "Voice"} call with ${call.peer.name}`}
        tabIndex={-1}
        className="relative flex h-[min(40rem,92dvh)] w-[min(56rem,100%)] flex-col overflow-hidden rounded-xl bg-[#111] text-white shadow-[var(--cast-stock-lift)] outline-none"
      >
        {/* Luôn có phần tử này (kể cả gọi thoại) vì âm thanh của người kia phát qua nó. */}
        <video
          ref={remoteRef}
          autoPlay
          playsInline
          className={cn(
            "absolute inset-0 size-full object-cover",
            !showRemoteVideo && "invisible",
          )}
        />

        {showRemoteVideo ? (
          <div className="relative z-10 bg-gradient-to-b from-black/60 to-transparent px-5 pt-4 pb-10">
            <p className="font-semibold">{call.peer.name}</p>
            <p role="status" className="text-sm text-white/80">
              <ElapsedTime />
            </p>
          </div>
        ) : (
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <ChatAvatar src={call.peer.avatar} alt={call.peer.name} size="xl" />
            <h2 className="text-2xl font-semibold">{call.peer.name}</h2>
            <p role="status" className="text-white/70">
              {statusText ?? <ElapsedTime />}
            </p>
          </div>
        )}

        {call.video && localStream && (
          <div className="absolute top-4 right-4 z-20 h-32 w-24 overflow-hidden rounded-card bg-black shadow-lg sm:h-36 sm:w-48">
            <video
              ref={localRef}
              autoPlay
              muted
              playsInline
              className={cn(
                "size-full -scale-x-100 object-cover",
                cameraOff && "invisible",
              )}
            />
            {cameraOff && (
              <VideoOff
                aria-label="Your camera is off"
                className="absolute inset-0 m-auto size-6 text-white/70"
              />
            )}
          </div>
        )}

        <div
          className={cn(
            "z-10 flex items-center justify-center gap-4 px-6 pb-6",
            showRemoteVideo
              ? "mt-auto bg-gradient-to-t from-black/60 to-transparent pt-10"
              : "pt-2",
          )}
        >
          {isIncomingRinging ? (
            <>
              <Button
                variant="destructive"
                size="icon-lg"
                title="Decline"
                aria-label="Decline call"
                onClick={endCall}
                className="size-14 rounded-full"
              >
                <PhoneOff className="size-6" />
              </Button>

              <Button
                size="icon-lg"
                title="Accept"
                aria-label={`Accept ${kind} call`}
                onClick={() => void acceptCall()}
                className="size-14 rounded-full bg-online text-white hover:bg-online/90"
              >
                {call.video ? (
                  <Video className="size-6" />
                ) : (
                  <Phone className="size-6" />
                )}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="ghost"
                size="icon-lg"
                title={micMuted ? "Unmute microphone" : "Mute microphone"}
                aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                aria-pressed={micMuted}
                disabled={!localStream}
                onClick={toggleMic}
                className={cn(CONTROL_CLASS, micMuted && "bg-white text-black hover:bg-white/90 hover:text-black")}
              >
                {micMuted ? <MicOff /> : <Mic />}
              </Button>

              {call.video && (
                <Button
                  variant="ghost"
                  size="icon-lg"
                  title={cameraOff ? "Turn camera on" : "Turn camera off"}
                  aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
                  aria-pressed={cameraOff}
                  disabled={!localStream}
                  onClick={toggleCamera}
                  className={cn(CONTROL_CLASS, cameraOff && "bg-white text-black hover:bg-white/90 hover:text-black")}
                >
                  {cameraOff ? <VideoOff /> : <Video />}
                </Button>
              )}

              <Button
                variant="destructive"
                size="icon-lg"
                title={call.status === "active" ? "Hang up" : "Cancel"}
                aria-label={call.status === "active" ? "Hang up" : "Cancel call"}
                onClick={endCall}
                className="size-12 rounded-full [@media(pointer:coarse)]:size-14"
              >
                <PhoneOff />
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function CallOverlay() {
  const call = useCallStore((state) => state.call);

  if (!call) return null;

  return <CallPanel call={call} />;
}
