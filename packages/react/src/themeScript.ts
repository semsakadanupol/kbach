import type { ThemeMode } from './darkModeStore';
import type { DarkModeStrategy } from './theme';

/**
 * The script that puts the saved theme on `<html>` before the first paint, so a visitor who chose
 * dark mode doesn't see the light page for a moment.
 *
 * It reads `localStorage['kbach-theme']` ('light' | 'dark' | 'system'), falls back to `defaultMode`
 * ('system' by default), and sets `dark`/`light` on `<html>` for the 'class' strategy and
 * `data-theme` for 'attribute'. Without `darkMode` it sets both; the store removes the one the page
 * doesn't use. Storage that throws (a sandboxed iframe) is caught.
 *
 * The Vite plugin adds it to index.html; with server rendering, render `<KbachThemeScript />` in
 * `<head>`.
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
