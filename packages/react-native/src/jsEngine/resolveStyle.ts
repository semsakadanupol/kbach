/**
 * A copy of `resolve_style.rs`: turns a class string into a flat React Native style object. The
 * public entry of the JS engine, used where no native module or WASM is available (Expo Go; see
 * nativeBridge.js.ts).
 *
 * On native only three variant kinds apply: dark, active and screen sizes. Every other variant
 * parses but never applies, as in the Rust engine.
 *
 * No unknown-class warnings here: they need the full web vocabulary, and this engine only has the
 * native part.
 */
import { parseClass } from './parser';
import { expandVariantGroups } from './groups';
import { expandComposeClasses } from './compose';
import { resolveUtilityNative } from './resolveUtilityNative';
import { reduceConstantMath } from './calc';
import { substituteModeAwareColorToken } from './resolvers/color';
import type { ThemeConfig } from '../theme';
import type { StyleObject } from '../nativeBridge';

const RESPONSIVE_BREAKPOINTS = new Set(['sm', 'md', 'lg', 'xl', '2xl']);

/**
 * What jsxRuntimeCore.ts puts in place of a state variant that holds (`hover:`, `focus:`,
 * `disabled:`, `aria-*`, `data-*`). Same as `STATE_HOLD_MARKER` in resolve_style.rs. Each one
 * counts toward specificity, so a held `hover:bg-x` beats a plain `bg-y`, like `dark:` does.
 */
const STATE_HOLD_MARKER = '_kbon';

function nativeModifierState(modifier: string, theme: ThemeConfig, colorScheme: string, pressed: boolean, width: number): boolean | null {
  if (modifier === STATE_HOLD_MARKER) return true;
  if (modifier === 'dark') return colorScheme === 'dark';
  if (modifier === 'active') return pressed;
  if (RESPONSIVE_BREAKPOINTS.has(modifier)) {
    const minWidth = theme.screens[modifier];
    if (minWidth === undefined) return null;
    return width >= minWidth;
  }
  // `min-[500px]:` and `max-[30rem]:`: the same width check as the named breakpoints. Uses
  // reduceConstantMath for px and rem. A percentage or viewport unit can't be checked here.
  if (modifier.startsWith('min-[') && modifier.endsWith(']')) {
    const px = reduceConstantMath(`calc(${modifier.slice(5, -1).trim()})`);
    return px === null ? null : width >= px;
  }
  // Strictly below, like max-md: (so it never overlaps min-[…] at the same value).
  if (modifier.startsWith('max-[') && modifier.endsWith(']')) {
    const px = reduceConstantMath(`calc(${modifier.slice(5, -1).trim()})`);
    return px === null ? null : width < px;
  }
  // Breakpoints from the theme that aren't in the list above (`extend.screens: { '3xl': 1920 }`
  // gives `3xl:` and `max-3xl:`). Own properties only, so "constructor" is never a breakpoint.
  const screen = (name: string) => (Object.prototype.hasOwnProperty.call(theme.screens, name) ? theme.screens[name] : undefined);
  const custom = screen(modifier);
  if (typeof custom === 'number') return width >= custom;
  if (modifier.startsWith('max-')) {
    const max = screen(modifier.slice(4));
    if (typeof max === 'number') return width < max;
  }
  // min-md: is md: spelled out
  if (modifier.startsWith('min-')) {
    const min = screen(modifier.slice(4));
    if (typeof min === 'number') return width >= min;
  }
  // not-dark:, and not- on a breakpoint (not-md:, not-max-md:) — resolve_style.rs.
  if (modifier.startsWith('not-')) {
    const rest = modifier.slice(4);
    if (rest === 'dark') return colorScheme !== 'dark';
    const isBreakpoint = (name: string) => typeof screen(name) === 'number';
    if (isBreakpoint(rest) || ((rest.startsWith('max-') || rest.startsWith('min-')) && isBreakpoint(rest.slice(4)))) {
      const holds = nativeModifierState(rest, theme, colorScheme, pressed, width);
      return holds === null ? null : !holds;
    }
  }
  return null;
}

/** CSS's kebab-case property names -> RN's camelCase style keys. */
function kebabToCamel(s: string): string {
  return s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
}

/** Kebab-case CSS properties whose values RN expects as unitless JS numbers, not strings. */
const NUMERIC_LENGTH_PROPS = new Set([
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'gap', 'column-gap', 'row-gap',
  'width', 'height', 'min-width', 'max-width', 'min-height', 'max-height',
  'top', 'right', 'bottom', 'left', 'inset',
  'border-radius', 'border-width', 'font-size', 'z-index',
  'line-height', 'letter-spacing',
  'flex', 'flex-grow', 'flex-shrink', 'order', 'flex-basis',
  'shadow-opacity', 'shadow-radius', 'elevation', 'opacity',
  // Per-side border widths and per-corner radii take plain numbers too.
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  'outline-width', 'outline-offset',
  // Transform parts whose React Native value is a number: translate (a length) and scale (a
  // factor). Rotate and skew stay out: React Native wants strings like "45deg".
  'transform-op-translate-x', 'transform-op-translate-y',
  'transform-op-scale-x', 'transform-op-scale-y',
]);

/** Marker property name (`resolvers/transform.ts`'s output) -> the RN transform-op key it accumulates into. */
const TRANSFORM_OP_KEYS: ReadonlyMap<string, string> = new Map([
  ['transform-op-translate-x', 'translateX'],
  ['transform-op-translate-y', 'translateY'],
  ['transform-op-rotate', 'rotate'],
  ['transform-op-rotate-x', 'rotateX'],
  ['transform-op-rotate-y', 'rotateY'],
  ['transform-op-rotate-z', 'rotateZ'],
  ['transform-op-skew-x', 'skewX'],
  ['transform-op-skew-y', 'skewY'],
  ['transform-op-scale-x', 'scaleX'],
  ['transform-op-scale-y', 'scaleY'],
]);

/** Fixed emission order for the assembled `transform` array, independent of source class order — same as TRANSFORM_OP_ORDER in resolve_style.rs. */
const TRANSFORM_OP_ORDER: readonly string[] =
  ['translateX', 'translateY', 'rotate', 'rotateX', 'rotateY', 'rotateZ', 'skewX', 'skewY', 'scaleX', 'scaleY'];

/** A bare percentage string ("50%", "-33.3%") — see resolve_style.rs's `is_plain_percentage` for why this must be "nothing but a percentage", not just "contains one" (a calc() string can contain a % and still be invalid). */
function isPlainPercentage(value: string): boolean {
  if (!value.endsWith('%')) return false;
  let digits = value.slice(0, -1);
  if (digits.startsWith('-')) digits = digits.slice(1);
  return digits.length > 0 && /^[0-9.]+$/.test(digits);
}

/**
 * Turns a CSS value into its React Native form, like resolve_style.rs's `rn_style_value`: removes
 * `px`, turns `rem` into × 16, reads plain numbers, keeps percentages, and reduces a constant
 * `calc()`/`clamp()`/`min()`/`max()` (see `./calc.ts`). For anything else (a `var(...)`, a calc
 * with a percentage) it returns `null` and a warning, and the caller drops the declaration.
 */
// Shortens the value for the warning so it stays readable. Same as resolve_style.rs.
function sanitizeForWarning(value: string): string {
  const MAX_CHARS = 60;
  const escaped = value.replace(/"/g, "'").replace(/[\n\r]/g, ' ');
  if (escaped.length <= MAX_CHARS) return escaped;
  return `${escaped.slice(0, MAX_CHARS)}…`;
}

function rnStyleValue(property: string, value: string): { value: string | number | null; warning: string | null } {
  // A non-hex color's opacity is a `color-mix()` on web; React Native can't
  // parse it, so native keeps the plain color. Mirrors resolve_style.rs.
  if (value.startsWith('color-mix(in srgb, ') && value.endsWith(', transparent)')) {
    const inner = value.slice('color-mix(in srgb, '.length, -', transparent)'.length);
    const space = inner.lastIndexOf(' ');
    if (space !== -1) return rnStyleValue(property, inner.slice(0, space));
  }
  // `aspect-ratio` -> a plain number (RN's New-Architecture prop parser
  // won't apply a CSS ratio string like "3 / 4"). Mirrors resolve_style.rs.
  if (property === 'aspect-ratio') {
    if (value.trim() === 'auto') return { value: null, warning: null };
    const parts = value.split('/').map((s) => s.trim());
    let n: number | null = null;
    if (parts.length === 1) {
      const a = Number(parts[0]);
      n = Number.isFinite(a) ? a : null;
    } else if (parts.length === 2) {
      const a = Number(parts[0]);
      const b = Number(parts[1]);
      n = Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? a / b : null;
    }
    return { value: n, warning: null };
  }

  if (!NUMERIC_LENGTH_PROPS.has(property)) {
    return { value, warning: null };
  }

  // `auto` is a real React Native value for margin, width, height, inset and flex-basis.
  if (value === 'auto') {
    return { value: 'auto', warning: null };
  }

  let px: number | null = null;
  if (value.endsWith('px')) {
    const n = Number(value.slice(0, -2));
    px = Number.isFinite(n) ? n : null;
  } else if (value.endsWith('rem')) {
    const n = Number(value.slice(0, -3));
    px = Number.isFinite(n) ? n * 16 : null;
  } else {
    const n = Number(value);
    px = value.trim() !== '' && Number.isFinite(n) ? n : null;
  }
  if (px !== null) return { value: px, warning: null };

  if (isPlainPercentage(value)) {
    return { value, warning: null };
  }

  const reduced = reduceConstantMath(value);
  if (reduced !== null) {
    return { value: reduced, warning: null };
  }

  // Plain text, one short line per part: the on-device LogBox shows raw text only. Keep the wording
  // the same as resolve_style.rs's warning.
  const sanitizedValue = sanitizeForWarning(value);
  const warning =
    `[Kbach] "${sanitizedValue}" isn't a valid native value for "${property}" — dropped.\n` +
    'calc()/min()/max()/clamp() only resolve on native when every operand is a constant px/rem length ' +
    '(no %, vw, vh, var(), or other viewport/CSS-variable units — those need real layout/DOM, which ' +
    "doesn't exist on native at paint time).\n" +
    'Fix: use a plain px/rem calc, a fraction utility (e.g. w-1/2), or resolve this value in JS instead.';
  return { value: null, warning };
}

/** `resolveStyleJs` plus the warnings it found (see `rnStyleValue`). */
export function resolveStyleJsWithWarnings(
  classString: string,
  theme: ThemeConfig,
  colorScheme: string,
  pressed: boolean,
  width: number,
): { style: StyleObject; warnings: string[] } {
  // variant groups (`hover:(a b)`) into plain classes first: groups.ts (resolve_style.rs does the same)
  // groups, then compose names into their classes, in front of the element's own (compose.ts)
  classString = expandComposeClasses(expandVariantGroups(classString), theme.compose);
  const style: StyleObject = {};
  const warnings: string[] = [];
  let shadowOffset: { width?: number; height?: number } | null = null;
  // Collects transform parts into React Native's ordered `transform` array, built at the end in
  // TRANSFORM_OP_ORDER. The same specificity rule as `style` applies per part. `transform-none`
  // clears everything collected so far.
  const transformOps = new Map<string, string | number>();
  // The highest specificity seen for each key. A class only overwrites a key when it's at least as
  // specific, so `dark:bg-black bg-white` and `bg-white dark:bg-black` both give black in dark
  // mode. Same specificity: the last one wins.
  const keySpecificity = new Map<string, number>();
  const transformSpecificity = new Map<string, number>();

  for (const rawToken of classString.split(/\s+/).filter(Boolean)) {
    // A mode-aware color name (`bg-surface`) becomes the hex for `colorScheme`. Other classes pass
    // through.
    const token = substituteModeAwareColorToken(rawToken, theme, colorScheme);
    const parsed = parseClass(token);
    const allModifiersHold = parsed.modifiers.every(
      (m) => nativeModifierState(m, theme, colorScheme, pressed, width) === true,
    );
    if (!allModifiersHold) continue;

    const decls = resolveUtilityNative(parsed, theme);
    if (decls === null) continue;

    // Every variant here holds, so their count is the specificity.
    const spec = parsed.modifiers.length;

    for (const d of decls) {
      if (d.property.startsWith('__')) {
        // divide/space markers — no RN child-combinator equivalent, out of scope.
        continue;
      }
      if (
        d.property.startsWith('--') ||
        d.value.includes('var(') ||
        d.property === 'outline' ||
        d.property === 'object-position' ||
        d.property === 'container-type' ||
        d.property === 'container-name'
      ) {
        // React Native can't read CSS variables or `var()`, and has no `outline` shorthand.
        continue;
      }
      if (d.property === 'shadow-offset-x' || d.property === 'shadow-offset-y') {
        // One nested `{width, height}` key — treat as a single unit for
        // specificity, same as resolve_style.rs.
        if (spec < (keySpecificity.get('shadowOffset') ?? 0)) continue;
        const n = Number(d.value);
        if (!Number.isFinite(n)) continue;
        if (shadowOffset === null) shadowOffset = {};
        shadowOffset[d.property === 'shadow-offset-x' ? 'width' : 'height'] = n;
        keySpecificity.set('shadowOffset', spec);
        continue;
      }
      if (d.property === 'transform-op-none') {
        // Reset directive — clears every op regardless of what set it, and
        // resets the ceiling; deliberately stays source-order-sensitive.
        transformOps.clear();
        transformSpecificity.clear();
        continue;
      }
      const opKey = TRANSFORM_OP_KEYS.get(d.property);
      if (opKey !== undefined) {
        if (spec < (transformSpecificity.get(opKey) ?? 0)) continue;
        const { value, warning } = rnStyleValue(d.property, d.value);
        if (warning !== null) warnings.push(warning);
        if (value !== null) {
          transformOps.set(opKey, value);
          transformSpecificity.set(opKey, spec);
        }
        continue;
      }
      const key = kebabToCamel(d.property);
      if (spec < (keySpecificity.get(key) ?? 0)) continue;
      const { value, warning } = rnStyleValue(d.property, d.value);
      if (warning !== null) warnings.push(warning);
      if (value !== null) {
        style[key] = value;
        keySpecificity.set(key, spec);
      }
    }
  }

  if (shadowOffset !== null) {
    style.shadowOffset = { width: shadowOffset.width ?? 0, height: shadowOffset.height ?? 0 };
  }

  if (transformOps.size > 0) {
    style.transform = TRANSFORM_OP_ORDER.filter((key) => transformOps.has(key)).map((key) => ({
      [key]: transformOps.get(key)!,
    }));
  }

  return { style, warnings };
}

export function resolveStyleJs(classString: string, theme: ThemeConfig, colorScheme: string, pressed: boolean, width: number): StyleObject {
  return resolveStyleJsWithWarnings(classString, theme, colorScheme, pressed, width).style;
}
