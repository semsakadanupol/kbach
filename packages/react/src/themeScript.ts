import type { ThemeMode } from './darkModeStore';
import type { DarkModeStrategy } from './theme';

/**
 * The script that puts the saved theme on `<html>` before the page first paints (2026-11-29), so a
 * visitor who chose dark mode doesn't see the light page for a moment while the app loads.
 *
 * It does what darkModeStore.ts does at startup, earlier: reads the saved choice
 * (`localStorage['kbach-theme']`: 'light' | 'dark' | 'system'), falls back to `defaultMode` (the
 * same value as `<ThemeProvider defaultMode>`, 'system' by default), and sets `dark`/`light` on
 * `<html>` for the 'class' strategy and `data-theme` for 'attribute'. Without `darkMode` it sets
 * both, which is right for either strategy: darkModeStore's own first apply removes the one the
 * page doesn't use. Storage that throws (a sandboxed iframe, blocked cookies) is caught.
 *
 * The Vite plugin puts it in index.html by itself; with server rendering (Next.js, React Router),
 * render `<KbachThemeScript />` in `<head>`.
 */
export interface ThemeScriptOptions {
  /** The mode for a visitor with no saved choice, as `<ThemeProvider defaultMode>`. Default 'system'. */
  defaultMode?: ThemeMode;
  /** Which markers to set; omitted, both ('class' and 'attribute'), which suits either strategy. */
  darkMode?: DarkModeStrategy;
}

const MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];

export function themeScript({ defaultMode = 'system', darkMode }: ThemeScriptOptions = {}): string {
  const fallback = MODES.includes(defaultMode) ? defaultMode : 'system';
  const setClass = darkMode !== 'attribute' && darkMode !== 'media';
  const setAttribute = darkMode !== 'class' && darkMode !== 'media';
  return [
    '(function(){try{',
    "var m=null;try{m=localStorage.getItem('kbach-theme')}catch(e){}",
    `if(m!=='light'&&m!=='dark'&&m!=='system')m=${JSON.stringify(fallback)};`,
    "var d=m==='dark'||(m==='system'&&!!window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches);",
    'var r=document.documentElement;',
    setClass ? "r.classList.toggle('dark',d);r.classList.toggle('light',!d);" : '',
    setAttribute ? "r.setAttribute('data-theme',d?'dark':'light');" : '',
    '}catch(e){}})();',
  ].join('');
}
