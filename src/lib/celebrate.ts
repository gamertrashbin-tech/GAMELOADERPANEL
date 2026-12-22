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

// canvas-confetti draws with requestAnimationFrame, which stops entirely
// while the tab or app is backgrounded — a burst that is mid-flight when
// that happens freezes on one frame, and the user comes back to particles
// stuck on the screen. The moment the page hides, every pending burst is
// cancelled and the canvas torn down, so nothing can ever survive an app
// switch or tab change. (The in-page teardown timer below stays as the
// second net for the page-visibility path.)
const handlePageHidden = () => {
  if (document.hidden) clearCelebration();
};
document.addEventListener('visibilitychange', handlePageHidden);
window.addEventListener('pagehide', clearCelebration);

/**
 * Fires timed confetti bursts with the site palette and guarantees the
 * canvas is removed afterwards.
 *
 * canvas-confetti animates through requestAnimationFrame, so a backgrounded
 * tab pauses it mid-flight and leaves particles frozen on screen ("stuck
 * celebration"). Three nets keep that impossible: bursts are skipped when
 * the page is already hidden, hiding the page cancels everything, and the
 * delayed reset() below always tears the canvas down — whether the
 * animation finished on its own or was interrupted.
 */
export function celebrate(...bursts: CelebrationBurst[]): void {
  clearCelebration(); // never stack on top of an earlier celebration

  // Nobody is watching — skipping also means no frozen frame can be
  // waiting for the user when they come back.
  if (document.hidden) return;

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
