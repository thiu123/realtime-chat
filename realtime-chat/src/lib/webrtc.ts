const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
];

// Chỉ có STUN thì hai người sau NAT đối xứng (mạng công ty, 4G) có thể không nối được; thêm TURN qua NEXT_PUBLIC_ICE_SERVERS (JSON).
export function getIceServers(): RTCIceServer[] {
  const raw = process.env.NEXT_PUBLIC_ICE_SERVERS;
  if (!raw) return DEFAULT_ICE_SERVERS;

  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as RTCIceServer[])
      : DEFAULT_ICE_SERVERS;
  } catch {
    console.error("NEXT_PUBLIC_ICE_SERVERS không phải JSON hợp lệ");
    return DEFAULT_ICE_SERVERS;
  }
}

export async function getLocalMedia(video: boolean): Promise<MediaStream> {
  // Trình duyệt chỉ cho dùng micro / camera trên HTTPS hoặc localhost.
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Calls need a secure (HTTPS) connection.");
  }

  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
    video: video
      ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }
      : false,
  });
}

export function describeMediaError(error: unknown, video: boolean): string {
  const device = video ? "microphone and camera" : "microphone";

  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError") {
      return `Allow access to your ${device} in the browser to make calls.`;
    }
    if (error.name === "NotFoundError") {
      return `No ${device} was found on this device.`;
    }
    if (error.name === "NotReadableError") {
      return `Your ${device} is being used by another app.`;
    }
  }

  return error instanceof Error ? error.message : "Couldn’t start the call.";
}
