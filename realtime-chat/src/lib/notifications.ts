/**
 * Các hàm bọc quanh API của trình duyệt cho thông báo tin nhắn: thông báo hệ điều hành,
 * âm thanh và việc "người dùng có đang nhìn app không".
 * Không đụng tới store hay socket, để dễ đọc và dùng lại.
 */

/** Tối đa bao nhiêu ký tự của tin nhắn hiện trong thông báo. */
const BODY_MAX_LENGTH = 140;

/** Hai tiếng ping gần nhau hơn khoảng này (ms) thì chỉ phát tiếng đầu, tránh chuỗi tin dồn dập kêu liên tục. */
const SOUND_COOLDOWN_MS = 800;

/** Người dùng có đang nhìn thấy app không: tab đang hiện VÀ cửa sổ đang được focus. */
export function isUserLookingAtApp(): boolean {
  return !document.hidden && document.hasFocus();
}

/** "unsupported" cho trình duyệt không có Notification API (ví dụ Safari trên iPhone khi chưa cài ra màn hình chính). */
export type NotificationSupport = NotificationPermission | "unsupported";

export function getNotificationPermission(): NotificationSupport {
  return typeof Notification === "undefined"
    ? "unsupported"
    : Notification.permission;
}

/** Hiện hộp thoại xin quyền. Phải gọi ngay trong lúc xử lý một cú bấm, nếu không Safari sẽ bỏ qua. */
export async function requestNotificationPermission(): Promise<NotificationSupport> {
  if (typeof Notification === "undefined") return "unsupported";

  return Notification.requestPermission();
}

interface MessageNotification {
  title: string;
  body: string;
  /** Cùng tag thì thông báo mới thay thế thông báo cũ, nên một người nhắn 10 tin không tạo 10 cái chồng nhau. */
  conversationId: string;
  onClick: () => void;
}

/** Hiện thông báo của hệ điều hành. Chưa được cấp quyền thì không làm gì. */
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
    // Chrome trên Android ném lỗi nếu tạo thông báo trực tiếp (chỉ cho qua service worker).
    // Thông báo là phần phụ, bỏ qua im lặng thay vì làm hỏng việc nhận tin.
  }
}

let audioContext: AudioContext | undefined;
let lastSoundAt = 0;

/**
 * Phát tiếng "ping" hai nốt. Tạo âm bằng Web Audio nên không cần file âm thanh nào.
 * Trình duyệt chặn âm thanh cho tới khi người dùng đã bấm/gõ gì đó trên trang; trường hợp đó
 * hàm này lặng lẽ không kêu (người dùng đã đăng nhập nên thực tế gần như luôn đã tương tác).
 */
export function playMessageSound() {
  const now = Date.now();
  if (now - lastSoundAt < SOUND_COOLDOWN_MS) return;
  lastSoundAt = now;

  try {
    audioContext ??= new AudioContext();
    const context = audioContext;

    if (context.state === "suspended") void context.resume();

    // [tần số Hz, độ trễ giây]: nốt la rồi nốt cao hơn, nghe như "ting-ting".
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

      // Tăng nhanh rồi tắt dần. Không được đi thẳng từ/đến 0 vì làm tiếng "tách" khó chịu.
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.15, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);

      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.2);
    }
  } catch {
    // Không có Web Audio thì thôi, không phải lỗi đáng báo.
  }
}
