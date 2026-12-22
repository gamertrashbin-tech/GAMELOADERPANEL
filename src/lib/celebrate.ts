import confetti from 'canvas-confetti';

/**
 * Site palette — blue → violet. The old orange bursts clashed with the
 * dark-navy theme, so every celebration now draws from this list.
 */
export const CONFETTI_COLORS = ['#4f6bff', '#6b82ff', '#8b5cf6', '#9e83ff', '#3890ff'];

type ConfettiOptions = NonNullable<Parameters<typeof confetti>[0]>;

export interface CelebrationBurst {
  /** Milliseconds to wait before this burst fires. */
  delay?: number;
  options: ConfettiOptions;
}

let pendingTimers: number[] = [];

/**
 * Stops any scheduled bursts and tears down the confetti canvas.
 * `confetti.reset()` is a no-op once an animation has finished normally,
 * so this is safe to call at any time — including component unmounts.
 */
export function clearCelebration(): void {
  for (const timer of pendingTimers) window.clearTimeout(timer);
  pendingTimers = [];
  try {
    confetti.reset();
  } catch {
    /* canvas already gone */
  }
}

/**
 * Fires timed confetti bursts with the site palette and guarantees the
 * canvas is removed afterwards.
 *
 * canvas-confetti animates through requestAnimationFrame, so a backgrounded
 * tab pauses it mid-flight and leaves particles frozen on screen ("stuck
 * celebration"). The delayed reset() below always tears the canvas down,
 * whether the animation finished on its own or was interrupted.
 */
export function celebrate(...bursts: CelebrationBurst[]): void {
  clearCelebration(); // never stack on top of an earlier celebration

  let lastDelay = 0;
  for (const { delay = 0, options } of bursts) {
    lastDelay = Math.max(lastDelay, delay);
    pendingTimers.push(
      window.setTimeout(() => {
        try {
          confetti({ ...options, colors: CONFETTI_COLORS });
        } catch {
          /* celebration is optional — the purchase stands without it */
        }
      }, delay)
    );
  }

  // Teardown net: longest burst + 4s covers a normal run (~2.5–3.5s) and
  // clears anything a paused animation left behind.
  pendingTimers.push(window.setTimeout(clearCelebration, lastDelay + 4000));
}
