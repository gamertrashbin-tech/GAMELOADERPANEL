// Website color themes — the admin Website Editor (Design → Website Color
// & UI) picks one, and the whole site follows: page, tiles, buttons, glows,
// borders, badges, focus rings, analytics chart and confetti all switch
// together.
//
// How it works: the default values live in src/index.css as `:root` tokens
// (they are byte-identical to the original Electric Blue look), and the
// `html[data-theme='crimson']` block overrides the same variables plus the
// Tailwind accent ramps (--color-emerald-*, --color-amber-*, …). Tailwind
// utilities compile to var(--color-…), so one attribute on <html> restyles
// everything — no reload. App.tsx applies it from settings/website and the
// index.html boot script paints the cached value before React mounts.

export type ThemeId = 'blue' | 'crimson';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  blurb: string;
  /** [page bg, bento tile, primary accent, secondary accent] — picker preview. */
  swatches: [string, string, string, string];
}

/** The picker's cards — order decides the layout in the Website Editor. */
export const THEMES: ThemeOption[] = [
  {
    id: 'blue',
    name: 'Electric Blue',
    blurb: 'The current Game Panel look — navy glass with electric blue → violet accents.',
    swatches: ['#0a0e16', '#0b101c', '#4f6bff', '#8b5cf6'],
  },
  {
    id: 'crimson',
    name: 'Crimson',
    blurb: 'Pure black with crimson red glows — the premium reference style.',
    swatches: ['#050506', '#0e0c0f', '#ff3347', '#f43f5e'],
  },
];

/** Anything that is not 'crimson' falls back to the default blue look. */
export function normalizeTheme(value: unknown): ThemeId {
  return value === 'crimson' ? 'crimson' : 'blue';
}

/** localStorage key mirrored by the boot script in index.html. */
const STORAGE_KEY = 'gp_theme';

/**
 * Flips <html data-theme> and caches the choice so the index.html boot
 * script can paint the right theme before React mounts (no blue flash on a
 * crimson site). Safe to call repeatedly — it is idempotent.
 */
export function applyTheme(value: unknown): ThemeId {
  const id = normalizeTheme(value);
  document.documentElement.setAttribute('data-theme', id);
  try {
    if (window.localStorage.getItem(STORAGE_KEY) !== id) {
      window.localStorage.setItem(STORAGE_KEY, id);
    }
  } catch {
    /* private mode — the settings subscription still applies it live */
  }
  return id;
}
