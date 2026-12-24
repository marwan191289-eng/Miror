let sharedAudioCtx: AudioContext | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtxClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtxClass) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtxClass();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Unlocks Web Audio API on user interaction (e.g., creating an alert or toggling sound)
 * so subsequent background price-stream triggers play cleanly.
 */
export function primeAlertAudio(): void {
  try {
    getOrCreateAudioContext();
  } catch {
    // ignore audio restrictions
  }
}

/**
 * Synthesizes a clean institutional 3-note harmonic chime using Web Audio API.
 */
export function playPriceAlertChime(direction: 'ABOVE' | 'BELOW' = 'ABOVE'): boolean {
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;

    const now = ctx.currentTime;
    // Ascending triad for upside breakout, crisp descending-resolve triad for downside target
    const notes =
      direction === 'ABOVE'
        ? [587.33, 739.99, 880.0] // D5 -> F#5 -> A5
        : [783.99, 659.25, 880.0]; // G5 -> E5 -> A5

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.13;
      const duration = idx === 2 ? 0.42 : 0.2;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      osc.stop(start + duration + 0.02);
    });

    return true;
  } catch {
    return false;
  }
}
