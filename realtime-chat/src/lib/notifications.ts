const BODY_MAX_LENGTH = 140;

// Hai tiếng ping gần nhau hơn mức này thì chỉ phát tiếng đầu, tránh tin dồn dập kêu liên tục.
const SOUND_COOLDOWN_MS = 800;

export function isUserLookingAtApp(): boolean {
  return !document.hidden && document.hasFocus();
}

// "unsupported": trình duyệt không có Notification API (vd Safari iPhone chưa cài ra màn hình chính).
export type NotificationSupport = NotificationPermission | "unsupported";

export function getNotificationPermission(): NotificationSupport {
  return typeof Notification === "undefined"
    ? "unsupported"
    : Notification.permission;
}

// Phải gọi ngay trong lúc xử lý một cú bấm, nếu không Safari sẽ bỏ qua.
export async function requestNotificationPermission(): Promise<NotificationSupport> {
  if (typeof Notification === "undefined") return "unsupported";

  return Notification.requestPermission();
}

interface MessageNotification {
  title: string;
  body: string;
  // Cùng tag thì thông báo mới thay cũ, nên 10 tin không tạo 10 cái chồng nhau.
  conversationId: string;
  onClick: () => void;
}

export function showMessageNotification({
  title,
  body,
  conversationId,
  onClick,
}: MessageNotification) {
  if (getNotificationPermission() !== "granted") return;

  const text =
    body.length > BODY_MAX_LENGTH ? `${body.slice(0, BODY_MAX_LENGTH)}…` : body;

  try {
    const notification = new Notification(title, {
      body: text,
      tag: conversationId,
    });

    notification.onclick = () => {
      window.focus(); // đưa tab của app lên trước
      notification.close();
      onClick();
    };
  } catch {
    // Chrome Android ném lỗi nếu tạo thông báo trực tiếp; đây là phần phụ nên bỏ qua im lặng.
  }
}

let audioContext: AudioContext | undefined;
let lastSoundAt = 0;

// Trình duyệt chặn âm thanh tới khi người dùng tương tác với trang; khi đó lặng lẽ không kêu.
export function playMessageSound() {
  const now = Date.now();
  if (now - lastSoundAt < SOUND_COOLDOWN_MS) return;
  lastSoundAt = now;

  try {
    audioContext ??= new AudioContext();
    const context = audioContext;

    if (context.state === "suspended") void context.resume();

    // [tần số Hz, độ trễ giây]
    const notes: [number, number][] = [
      [880, 0],
      [1175, 0.09],
    ];

    for (const [frequency, delay] of notes) {
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = "sine";
      oscillator.frequency.value = frequency;

      // Không đi thẳng từ/đến 0 vì làm tiếng "tách" khó chịu.
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.15, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);

      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.2);
    }
  } catch {
    // Không có Web Audio thì bỏ qua.
  }
}
