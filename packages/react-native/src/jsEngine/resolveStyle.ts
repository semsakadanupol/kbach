/**
 * A copy of `resolve_style.rs`: turns a class string into a flat React Native style object. The
 * public entry of the JS engine, used where no native module or WASM is available (Expo Go; see
 * nativeBridge.ts).
 *
 * On native only three variant kinds apply: dark, active and screen sizes. Every other variant
 * parses but never applies, as in the Rust engine.
 *
 * No unknown-class warnings here: they need the full web vocabulary, and this engine only has the
 * native part.
 */
import { parseClass } from './parser';
import { expandVariantGroups } from './groups';
import { expandComposeClasses, OWN_CLASSES } from './compose';
import { LIMIT, narrowness } from './narrowness';
import { resolveUtilityNative } from './resolveUtilityNative';
import { reduceConstantMath } from './calc';
import { substituteModeAwareColorToken } from './resolvers/color';
import type { Declaration } from './shared';
import type { ThemeConfig } from '../theme';
import type { StyleObject } from '../nativeBridge';

const RESPONSIVE_BREAKPOINTS = new Set(['sm', 'md', 'lg', 'xl', '2xl']);

/**
 * What stateVariants.ts puts in place of a state variant that holds (`hover:`, `focus:`,
 * `disabled:`, `aria-*`, `data-*`). Same as `STATE_HOLD_MARKER` in resolve_style.rs. Each one
 * counts toward specificity, so a held `hover:bg-x` beats a plain `bg-y`, like `dark:` does.
 */
const STATE_HOLD_MARKER = '_kbon';

function nativeModifierState(
  modifier: string,
  theme: ThemeConfig,
  colorScheme: string,
  pressed: boolean,
  width: number,
): boolean | null {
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
  const screen = (name: string) =>
    Object.prototype.hasOwnProperty.call(theme.screens, name) ? theme.screens[name] : undefined;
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

/** The order of the `transform` array, whatever the order of the classes. Same as in resolve_style.rs. */
const TRANSFORM_OP_ORDER: readonly string[] = [
  'translateX', 'translateY', 'rotate', 'rotateX', 'rotateY', 'rotateZ', 'skewX', 'skewY', 'scaleX', 'scaleY',
];

/** Nothing but a percentage ("50%", "-33.3%"): a calc() can contain one and still be invalid. */
function isPlainPercentage(value: string): boolean {
  if (!value.endsWith('%')) return false;
  let digits = value.slice(0, -1);
  if (digits.startsWith('-')) digits = digits.slice(1);
  return digits.length > 0 && /^[0-9.]+$/.test(digits);
}

/** Shortens the value for the warning so it stays readable. Same as resolve_style.rs. */
function sanitizeForWarning(value: string): string {
  const MAX_CHARS = 60;
  const escaped = value.replace(/"/g, "'").replace(/[\n\r]/g, ' ');
  if (escaped.length <= MAX_CHARS) return escaped;
  return `${escaped.slice(0, MAX_CHARS)}…`;
}

/**
 * Turns a CSS value into its React Native form, like resolve_style.rs's `rn_style_value`: removes
 * `px`, turns `rem` into × 16, reads plain numbers, keeps percentages, and reduces a constant
 * `calc()`/`clamp()`/`min()`/`max()` (see `./calc.ts`). For anything else (a `var(...)`, a calc
 * with a percentage) it returns `null` and a warning, and the caller drops the declaration.
 */
function rnStyleValue(property: string, value: string): { value: string | number | null; warning: string | null } {
  // A non-hex color's opacity is a `color-mix()` on web; React Native can't
  // parse it, so native keeps the plain color. Mirrors resolve_style.rs.
  if (value.startsWith('color-mix(in srgb, ') && value.endsWith(', transparent)')) {
    const inner = value.slice('color-mix(in srgb, '.length, -', transparent)'.length);
    const space = inner.lastIndexOf(' ');
    if (space !== -1) return rnStyleValue(property, inner.slice(0, space));
  }
  // React Native doesn't apply a ratio written as text ("3 / 4").
  if (property === 'aspect-ratio') {
    if (value.trim() === 'auto') return { value: null, warning: null };
    return { value: ratioOf(value), warning: null };
  }

  if (!NUMERIC_LENGTH_PROPS.has(property)) {
    return { value, warning: null };
  }

  // `auto` is a real React Native value for margin, width, height, inset and flex-basis.
  if (value === 'auto') {
    return { value: 'auto', warning: null };
  }

  const px = lengthInPx(value);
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

/** "3 / 4" -> 0.75, and "1.5" -> 1.5. */
function ratioOf(value: string): number | null {
  const [width, height = 1, ...more] = value.split('/').map((side) => Number(side.trim()));
  const isRatio = more.length === 0 && Number.isFinite(width) && Number.isFinite(height) && height !== 0;
  return isRatio ? width! / height : null;
}

/** "12px" -> 12, "1rem" -> 16, "12" -> 12. */
function lengthInPx(value: string): number | null {
  let amount = value;
  let size = 1;
  if (value.endsWith('px')) {
    amount = value.slice(0, -2);
  } else if (value.endsWith('rem')) {
    amount = value.slice(0, -3);
    size = 16;
  } else if (value.trim() === '') {
    return null;
  }
  const n = Number(amount);
  return Number.isFinite(n) ? n * size : null;
}

/** `resolveStyleJs` plus the warnings it found (see `rnStyleValue`). */
export function resolveStyleJsWithWarnings(
  classString: string,
  theme: ThemeConfig,
  colorScheme: string,
  pressed: boolean,
  width: number,
): { style: StyleObject; warnings: string[] } {
  // Variant groups (`hover:(a b)`) into plain classes first, then compose names into their classes,
  // in front of the element's own.
  const classes = expandComposeClasses(expandVariantGroups(classString), theme.compose);
  const style = new StyleBuilder();

  const tokens = classes.split(/\s+/).filter(Boolean);
  let own = !tokens.includes(OWN_CLASSES);
  for (const rawToken of tokens) {
    if (rawToken === OWN_CLASSES) {
      own = true;
      continue;
    }
    // A mode-aware color name (`bg-surface`) becomes the hex for `colorScheme`. Other classes pass
    // through.
    const parsed = parseClass(substituteModeAwareColorToken(rawToken, theme, colorScheme));
    const applies = parsed.modifiers.every(
      (modifier) => nativeModifierState(modifier, theme, colorScheme, pressed, width) === true,
    );
    if (!applies) continue;

    // Every variant here holds, so their count comes first. Then the element's own classes beat a
    // compose name's, and the narrower class wins (`pl-8` over `px-4`).
    const specificity = (parsed.modifiers.length * 2 + (own ? 1 : 0)) * LIMIT + narrowness(parsed);
    for (const declaration of resolveUtilityNative(parsed, theme) ?? []) style.add(declaration, specificity);
  }

  return style.finish();
}

/**
 * Puts a React Native style together, one declaration at a time, as resolve_style.rs's
 * `StyleBuilder` does.
 *
 * Every key keeps the highest specificity that set it, and a class only overwrites a key when it's
 * at least as specific: `dark:bg-black bg-white` and `bg-white dark:bg-black` both give black in
 * dark mode. Same specificity: the last one wins.
 */
class StyleBuilder {
  private readonly style: StyleObject = {};
  private readonly specificity = new Map<string, number>();
  private readonly shadowOffset: { width?: number; height?: number } = {};
  /** The parts of React Native's ordered `transform` array, which `finish` builds. */
  private readonly transforms = new Map<string, string | number>();
  private readonly transformSpecificity = new Map<string, number>();
  private readonly warnings: string[] = [];

  add(declaration: Declaration, specificity: number): void {
    if (isWebOnly(declaration)) return;
    const { property, value } = declaration;
    if (property === 'shadow-offset-x') return this.addShadowOffset('width', value, specificity);
    if (property === 'shadow-offset-y') return this.addShadowOffset('height', value, specificity);
    if (property === 'transform-op-none') {
      // Clears every part collected so far, whatever its specificity, and lets later ones start
      // again. Order-dependent on purpose.
      this.transforms.clear();
      this.transformSpecificity.clear();
      return;
    }

    const part = TRANSFORM_OP_KEYS.get(property);
    const key = part ?? kebabToCamel(property);
    const specificities = part ? this.transformSpecificity : this.specificity;
    if (specificity < (specificities.get(key) ?? 0)) return;

    const { value: nativeValue, warning } = rnStyleValue(property, value);
    if (warning !== null) this.warnings.push(warning);
    if (nativeValue === null) return;
    if (part) this.transforms.set(part, nativeValue);
    else this.style[key] = nativeValue;
    specificities.set(key, specificity);
  }

  /** `shadowOffset` is `{ width, height }`, and counts as one key. */
  private addShadowOffset(axis: 'width' | 'height', value: string, specificity: number): void {
    const offset = Number(value);
    if (specificity < (this.specificity.get('shadowOffset') ?? 0) || !Number.isFinite(offset)) return;
    this.shadowOffset[axis] = offset;
    this.specificity.set('shadowOffset', specificity);
  }

  finish(): { style: StyleObject; warnings: string[] } {
    const { style, shadowOffset, transforms, warnings } = this;
    if (this.specificity.has('shadowOffset')) {
      style.shadowOffset = { width: shadowOffset.width ?? 0, height: shadowOffset.height ?? 0 };
    }
    if (transforms.size > 0) {
      style.transform = TRANSFORM_OP_ORDER.filter((part) => transforms.has(part)).map((part) => ({
        [part]: transforms.get(part)!,
      }));
    }
    return { style, warnings };
  }
}

/** Properties React Native doesn't have. */
const WEB_ONLY_PROPERTIES = new Set(['outline', 'object-position', 'container-type', 'container-name']);

/** Declarations that only mean something in a browser: see `is_web_only` in resolve_style.rs. */
function isWebOnly({ property, value }: Declaration): boolean {
  return (
    property.startsWith('__') || property.startsWith('--') || value.includes('var(') || WEB_ONLY_PROPERTIES.has(property)
  );
}

export function resolveStyleJs(
  classString: string,
  theme: ThemeConfig,
  colorScheme: string,
  pressed: boolean,
  width: number,
): StyleObject {
  return resolveStyleJsWithWarnings(classString, theme, colorScheme, pressed, width).style;
}
