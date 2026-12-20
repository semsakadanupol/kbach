import type { DarkModeStrategy, ThemeConfig } from './theme';

/** `#rgb` or `#rrggbb` as `[r, g, b]` (0–255), or `null`. */
export function parseHexRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function wrapDarkDecls(strategy: DarkModeStrategy, decls: string): string {
  // Mirrors darkModeStore.ts's applyToDom/css.rs's wrap_dark_scheme — same
  // three strategies, same selector shapes, kept in sync deliberately.
  switch (strategy) {
    case 'class':
      return `.dark { ${decls} }`;
    case 'media':
      return `@media (prefers-color-scheme: dark) { :root { ${decls} } }`;
    case 'attribute':
    default:
      return `[data-theme="dark"] { ${decls} }`;
  }
}

/**
 * Each light/dark hex color's channels as `--kb-color-<name>` declarations: all of them, or only
 * the names in `used`.
 */
function modeAwareDecls(theme: ThemeConfig, used?: Set<string>): { light: string[]; dark: string[] } {
  const light: string[] = [];
  const dark: string[] = [];
  for (const [name, value] of Object.entries(theme.colors)) {
    if (typeof value === 'string' || (used && !used.has(name))) continue;
    const l = parseHexRgb(value.light);
    const d = parseHexRgb(value.dark);
    if (!l || !d) continue;
    light.push(`--kb-color-${name}: ${l.join(',')};`);
    dark.push(`--kb-color-${name}: ${d.join(',')};`);
  }
  return { light, dark };
}

/**
 * Defines each light/dark color's `--kb-color-<name>`: the light values on `:root`, the dark ones
 * under the theme's dark-mode selector. Empty without such colors. The static plugins write it into
 * kbach.css; `ensureColorVariablesInjected` injects it at run time.
 */
export function colorVariablesCss(theme: ThemeConfig): string {
  const { light, dark } = modeAwareDecls(theme);
  if (light.length === 0) return '';
  return `:root { ${light.join(' ')} }\n${wrapDarkDecls(theme.darkMode, dark.join(' '))}`;
}

/**
 * For kbach.css: the light declarations (for its one `:root`) and the dark ones wrapped in the
 * dark-mode selector. Only the colors its rules use: at run time `kb()` and `useColors()` inject
 * all of them.
 */
export function colorVariableParts(theme: ThemeConfig, used: Set<string>): { light: string[]; dark: string } {
  const { light, dark } = modeAwareDecls(theme, used);
  return { light, dark: dark.length ? wrapDarkDecls(theme.darkMode, dark.join(' ')) : '' };
}

/**
 * The theme for the engine when class names can't be rewritten: each `{ light, dark }` color with
 * hex on both sides becomes `rgb(var(--kb-color-<name>))`.
 *
 * For a pair, the engine would rewrite the class (`bg-surface` -> `bg-[#f9fafb] dark:bg-[#111827]`)
 * and style only the rewritten text. `kb()` can hand that back as the className, but a class in
 * source (kbach.css) or in a page's HTML (the CDN script) stays `bg-surface`. With a variable,
 * `.bg-surface` itself gets a rule, and `colorVariablesCss` defines both sides. Opacity suffixes
 * (`bg-surface/50`) work, through `color-mix()`.
 */
export function withColorVariables(theme: ThemeConfig): ThemeConfig {
  let changed = false;
  const colors: ThemeConfig['colors'] = {};
  for (const [name, value] of Object.entries(theme.colors)) {
    if (typeof value !== 'string' && parseHexRgb(value.light) && parseHexRgb(value.dark)) {
      colors[name] = `rgb(var(--kb-color-${name}))`;
      changed = true;
    } else {
      colors[name] = value;
    }
  }
  return changed ? { ...theme, colors } : theme;
}

const STYLE_ID = 'kbach-colors';

// The theme last injected for. A new theme is always a new object, so comparing references is
// enough, and the same theme again costs nothing.
let injectedForTheme: ThemeConfig | null = null;

/**
 * Injects `--kb-color-<name>: r,g,b` for each light/dark color, on `:root` and under the dark-mode
 * selector. `useColors()` then hands out `rgb(var(--kb-color-<name>))`, which follows the mode with
 * no re-render. Channels, not hex, so `rgba(var(--x), 0.5)` works too.
 *
 * A pair that isn't hex gets no variable; useColors() resolves it from `isDark` instead.
 */
export function ensureColorVariablesInjected(theme: ThemeConfig): void {
  if (typeof document === 'undefined') return;
  if (injectedForTheme === theme) return;
  injectedForTheme = theme;

  const css = colorVariablesCss(theme);
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!css) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ID;
    document.head.insertBefore(el, document.head.firstChild);
  }
  el.textContent = css;
}

/** Exported for tests only. */
export function _resetForTests(): void {
  injectedForTheme = null;
  document.getElementById(STYLE_ID)?.remove();
}
