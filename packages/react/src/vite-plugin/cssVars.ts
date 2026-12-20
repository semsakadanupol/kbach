// Moves repeated plain colors and spacing values in kbach.css into :root variables. Light/dark
// colors arrive as variables already (withColorVariables).
import type { ThemeConfig } from '../theme';

export interface VarMap {
  replacements: Map<string, string>;
  declarations: Map<string, string>;
}

function hexToRgbTriplet(hex: string): string | null {
  const h = hex.replace('#', '');
  const expand = (s: string) => (s.length === 3 ? s.split('').map((c) => c + c).join('') : s);
  const full = expand(h);
  if (full.length !== 6) return null;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return null;
  return `${r},${g},${b}`;
}

/**
 * The plain hex theme colors `cssText` uses, as a value (`border-color: #hex`) or as the rgba() the
 * engine writes for opacity.
 */
export function buildColorVarMap(theme: ThemeConfig, cssText: string): VarMap {
  const replacements = new Map<string, string>();
  const declarations = new Map<string, string>();

  for (const [name, value] of Object.entries(theme.colors)) {
    if (typeof value !== 'string') continue; // mode-aware — not extracted, see file header

    const varName = `--color-${name}`;
    if (cssText.includes(value)) {
      replacements.set(value, `var(${varName})`);
      declarations.set(varName, value);
    }

    const triplet = hexToRgbTriplet(value);
    if (!triplet) continue;
    const rgbaPrefix = `rgba(${triplet},`;
    if (cssText.includes(rgbaPrefix)) {
      const rgbVarName = `--color-${name}-rgb`;
      replacements.set(rgbaPrefix, `rgba(var(${rgbVarName}),`);
      declarations.set(rgbVarName, triplet);
    }
  }

  return { replacements, declarations };
}

// Only on properties that use the spacing scale, so a font size with the same number is left alone.
const SPACING_PROPS = new Set([
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'gap', 'column-gap', 'row-gap',
  'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
  'top', 'right', 'bottom', 'left',
]);

export function buildSpacingVarMap(theme: ThemeConfig, cssText: string): VarMap {
  const replacements = new Map<string, string>();
  const declarations = new Map<string, string>();

  const pxToKey = new Map<number, string>();
  for (const [key, val] of Object.entries(theme.spacing)) {
    if (!pxToKey.has(val)) pxToKey.set(val, key);
  }
  const varNameFor = (key: string) => `--spacing-${key.replace(/\./g, '_')}`;

  const declRe = /([a-z-]+): (\d+(?:\.\d+)?)px/g;
  let m: RegExpExecArray | null;
  while ((m = declRe.exec(cssText)) !== null) {
    const [, prop, numStr] = m;
    if (!SPACING_PROPS.has(prop!)) continue;
    const key = pxToKey.get(parseFloat(numStr!));
    if (key === undefined) continue;
    const varName = varNameFor(key);
    replacements.set(`${prop}: ${numStr}px`, `${prop}: var(${varName})`);
    declarations.set(varName, `${numStr}px`);
  }

  return { replacements, declarations };
}

/**
 * Applies the var maps to `cssText`, longest first, only inside each rule's innermost `{ … }`,
 * never in a selector or an `@media`. A theme value can appear in a selector
 * (`.text-\[transparent\]`), and replacing it there would break the class. An arbitrary value can't
 * hold a brace, so the innermost block is always the declarations.
 */
export function applyVarMap(cssText: string, ...maps: VarMap[]): { text: string; declarations: Map<string, string> } {
  const replacements = new Map<string, string>();
  const declarations = new Map<string, string>();
  for (const map of maps) {
    for (const [k, v] of map.replacements) replacements.set(k, v);
    for (const [k, v] of map.declarations) declarations.set(k, v);
  }

  const sorted = [...replacements].sort(([a], [b]) => b.length - a.length);
  const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = sorted.map(([pattern, replacement]) => [new RegExp(escapeRegex(pattern), 'g'), replacement] as const);

  const text = cssText.replace(/\{([^{}]*)\}/g, (_whole, inner: string) => {
    let replaced = inner;
    for (const [re, replacement] of patterns) {
      replaced = replaced.replace(re, () => replacement);
    }
    return `{${replaced}}`;
  });

  return { text, declarations };
}
