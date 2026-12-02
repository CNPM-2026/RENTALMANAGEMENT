"use client";

let lastSoundAt = 0;
let sharedAudioContext: AudioContext | null = null;

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

/**
 * Phát âm báo nhẹ kiểu Messenger khi có tin nhắn mới đến.
 * An toàn với SSR, tab không tương tác hoặc trình duyệt chặn autoplay (bỏ qua âm thầm).
 */
export function playIncomingMessageSound(): void {
  if (typeof window === "undefined") return;

  const now = Date.now();
  if (now - lastSoundAt < 800) return;

  try {
    const AudioCtx =
      window.AudioContext ??
      (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioContext) {
      sharedAudioContext = new AudioCtx();
    }
    const ctx = sharedAudioContext;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => undefined);
    }
    if (ctx.state !== "running") return;

    lastSoundAt = now;
    const start = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = "sine";
    osc2.type = "sine";
    osc1.frequency.setValueAtTime(784, start); // G5
    osc2.frequency.setValueAtTime(1046.5, start + 0.08); // C6

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.06, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.035, start + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(start);
    osc1.stop(start + 0.09);
    osc2.start(start + 0.08);
    osc2.stop(start + 0.25);
  } catch {
    // Bỏ qua nếu môi trường không hỗ trợ Web Audio API
  }
}
