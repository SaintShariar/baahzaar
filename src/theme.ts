export type Theme = 'millennium' | 'pearl' | 'arcade' | 'clean';

export const THEMES: { value: Theme; label: string; hint: string }[] = [
  { value: 'millennium', label: 'Millennium', hint: 'Indigo night, lavender chrome and ice-cyan readouts' },
  { value: 'pearl', label: 'Pearl', hint: 'Millennium Pearl: pearl-silver chassis with violet and cyan' },
  { value: 'arcade', label: 'HUD', hint: 'Neon heads-up display on deep navy' },
  { value: 'clean', label: 'Flat', hint: 'Minimal flat graphite' },
];

const THEME_KEY = 'baahzaar.theme';
/** Pre-theme "chart look" setting: 'arcade' (the old default) or 'clean'. */
const LEGACY_FX_KEY = 'baahzaar.fx';

const isTheme = (v: unknown): v is Theme => THEMES.some((t) => t.value === v);

/**
 * Saved theme, or Millennium for anyone who never picked one. Only an explicit switch to
 * the old flat look survives the migration, since the old HUD look was the default.
 */
export function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (isTheme(saved)) return saved;
    return localStorage.getItem(LEGACY_FX_KEY) === 'clean' ? 'clean' : 'millennium';
  } catch {
    return 'millennium';
  }
}

export function saveTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore storage errors */
  }
}

const SURFACE: Record<Theme, string> = { millennium: '#0e0c1d', pearl: '#e9e7f1', arcade: '#060911', clean: '#0e1117' };

/** Themes live on <html> so modals and the splash screen outside the terminal match. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  if (theme === 'millennium' || theme === 'pearl') root.dataset.y2k = '';
  else delete root.dataset.y2k;
  root.style.colorScheme = theme === 'pearl' ? 'light' : 'dark';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', SURFACE[theme]);
}

export const themeSurface = (theme: Theme) => SURFACE[theme];
