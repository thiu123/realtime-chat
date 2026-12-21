const RING_INTERVAL_MS = 2500;

// Trình duyệt chặn âm thanh tới khi người dùng tương tác với trang; khi đó lặng lẽ không kêu.
export function startRingtone(): () => void {
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch {
    return () => {};
  }

  if (context.state === "suspended") void context.resume();

  const ring = () => {
    const start = context.currentTime;

    for (const frequency of [440, 480]) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();

      oscillator.type = "sine";
      oscillator.frequency.value = frequency;

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.05);
      gain.gain.setValueAtTime(0.12, start + 0.9);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1);

      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 1.05);
    }
  };

  ring();
  const timer = setInterval(ring, RING_INTERVAL_MS);

  return () => {
    clearInterval(timer);
    void context.close();
  };
}
