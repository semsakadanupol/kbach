import type { ThemeMode } from './darkModeStore';

/**
 * The script `<KbachStyles />` puts in the HTML on Expo Web: it marks `<html>` with the saved theme
 * before the first paint, so a visitor who chose dark mode doesn't see the light page for a moment.
 * The same as @kbach/react's themeScript.ts.
 *
 * It reads `localStorage['kbach-theme']` ('light' | 'dark' | 'system'; darkModeStore.ts writes it),
 * falls back to `defaultMode`, and sets both `dark`/`light` on `<html>` (the 'class' strategy) and
 * `data-theme` (the 'attribute' one); the store removes the one the page doesn't use as it loads.
 * Storage that throws (a sandboxed frame) is caught.
 */
const MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];

export function themeScript(defaultMode: ThemeMode = 'system'): string {
  const fallback = MODES.includes(defaultMode) ? defaultMode : 'system';
  return [
    '(function(){try{',
    "var m=null;try{m=localStorage.getItem('kbach-theme')}catch(e){}",
    `if(m!=='light'&&m!=='dark'&&m!=='system')m=${JSON.stringify(fallback)};`,
    "var d=m==='dark'||(m==='system'&&!!window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches);",
    'var r=document.documentElement;',
    "r.classList.toggle('dark',d);r.classList.toggle('light',!d);",
    "r.setAttribute('data-theme',d?'dark':'light');",
    '}catch(e){}})();',
  ].join('');
}
