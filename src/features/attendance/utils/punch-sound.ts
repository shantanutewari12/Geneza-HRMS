/** Short Web Audio beep for clock in / out (no asset file required). */
export function playPunchSound(kind: "IN" | "OUT") {
    if (typeof window === "undefined") return;
    try {
        const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const oscillator = ctx.createOscillator();
        const gain = ctx.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = kind === "IN" ? 880 : 620;
        gain.gain.value = 0.0001;
        oscillator.connect(gain);
        gain.connect(ctx.destination);
        const now = ctx.currentTime;
        gain.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        oscillator.start(now);
        oscillator.stop(now + 0.2);
        oscillator.onended = () => {
            void ctx.close().catch(() => undefined);
        };
    } catch {
        // Autoplay / unsupported AudioContext — punch still succeeds silently.
    }
}
