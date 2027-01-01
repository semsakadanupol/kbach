/**
 * A copy of `resolvers/color.rs`'s `lookup_hex`, `color_value` and `split_opacity`. Native colors
 * can't use `var()`, so opacity is baked into an `rgba(...)` string. `border.ts` uses `colorValue`
 * for border, ring and outline colors.
 *
 * A mode-aware `{ light, dark }` color doesn't resolve in this lookup;
 * `substituteModeAwareColorToken` below has already turned its name into one hex value.
 */
import type { ColorEntry, ThemeConfig } from '../../theme';
import { colorWithOpacity, parseAlpha, type Alpha, type ParsedClass } from '../parser';

// Only used within this file — not part of the jsEngine's public surface.
function lookupHex(theme: ThemeConfig, key: string): string | null {
  const entry = theme.colors[key];
  return typeof entry === 'string' ? entry : null;
}

// The prefixes a mode-aware color name works with. Same list as resolvers/color.rs.
const MODE_AWARE_COLOR_PREFIXES = ['bg-', 'text-', 'border-'] as const;

interface ModeAwareColor {
  prefix: string;
  opacity: Alpha | null;
  light: string;
  dark: string;
}

/**
 * Like `find_mode_aware_color` in resolvers/color.rs. Splits a `/N` opacity off the name first, so
 * `bg-surface/50` finds `surface`.
 */
function findModeAwareColor(base: string, theme: ThemeConfig): ModeAwareColor | null {
  const important = base.startsWith('!') ? '!' : '';
  const rest = important ? base.slice(1) : base;
  for (const prefix of MODE_AWARE_COLOR_PREFIXES) {
    if (!rest.startsWith(prefix)) continue;
    const [name, opacity] = splitOpacity(rest.slice(prefix.length));
    const entry: ColorEntry | undefined = theme.colors[name];
    if (typeof entry === 'object' && entry !== null) {
      return { prefix: `${important}${prefix}`, opacity, light: entry.light, dark: entry.dark };
    }
  }
  return null;
}

/** Bakes an optional opacity into `hex` as `rgba(...)`, the same way `colorValue` does. */
function applyOpacityToHex(hex: string, opacity: Alpha | null): string {
  if (opacity === null) return hex;
  if (hexToRgb(hex) === null) return hex;
  // back into a class token (`bg-[…]`): spaces are written as underscores
  return colorWithOpacity(hex.trim(), opacity).replace(/ /g, '_');
}

/**
 * Replaces a mode-aware color name with the hex for the current `colorScheme` (`bg-surface` ->
 * `bg-[#f9fafb]`). Like `substitute_mode_aware_color_token` in resolve_style.rs. Native knows the
 * mode when it resolves, so it only needs one side. Variants on the class stay;
 * `nativeModifierState` still decides whether the class applies.
 */
export function substituteModeAwareColorToken(token: string, theme: ThemeConfig, colorScheme: string): string {
  const segments = token.split(':');
  const base = segments.pop() ?? token;
  const modifierPrefix = segments.length > 0 ? `${segments.join(':')}:` : '';

  const found = findModeAwareColor(base, theme);
  if (found === null) return token;
  const hex = colorScheme === 'dark' ? found.dark : found.light;
  return `${modifierPrefix}${found.prefix}[${applyOpacityToHex(hex, found.opacity)}]`;
}

/**
 * Whether the class string uses a mode-aware color through a plain `bg-`, `text-` or `border-`
 * class, with no variants anywhere. reactiveElement.ts uses it for every engine, to know that an
 * element needs to update when the theme changes even without a `dark:` class.
 */
export function classStringUsesModeAwareColor(classString: string, theme: ThemeConfig): boolean {
  return classString.split(/\s+/).some((rawToken) => {
    if (!rawToken) return false;
    const segments = rawToken.split(':');
    const base = segments.pop() ?? rawToken;
    return findModeAwareColor(base, theme) !== null;
  });
}

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Splits a `/N` opacity off a color (`bg-orange-5/50`). Every Tailwind v4 form works (see parser.ts
 * `parseAlpha`): `/50`, `/2.5`, `/[0.37]`, `/[37%]`, `/(--o)`. Splits at the first `/`, since color
 * names have none, so `/[calc(1/2)]` stays whole.
 */
function splitOpacity(value: string): [string, Alpha | null] {
  const slash = value.indexOf('/');
  if (slash === -1) return [value, null];
  const alpha = parseAlpha(value.slice(slash + 1));
  return alpha === null ? [value, null] : [value.slice(0, slash), alpha];
}

/**
 * Looks up a named color and bakes a `/N` opacity into `rgba(...)`. Arbitrary values are used as
 * they are.
 */
export function colorValue(theme: ThemeConfig, parsed: ParsedClass): string | null {
  const value = parsed.value;
  if (value === null) return null;
  if (parsed.isArbitrary) return value;
  const [name, opacity] = splitOpacity(value);
  const hex = lookupHex(theme, name);
  if (hex === null) return null;
  // rgba() for a hex with a known opacity, color-mix() otherwise (a
  // non-hex color, a runtime `/(--o)`) — color.rs's identical rule.
  return opacity === null ? hex : colorWithOpacity(hex, opacity);
}

// Mirrors resolvers/color.rs's identical LENGTH_UNITS constant exactly.
const LENGTH_UNITS = ['px', 'rem', 'em', '%', 'vh', 'vw'];

/**
 * True if `value` looks like a CSS length (a number, maybe with a unit like "20px" or "100%")
 * rather than a color.
 */
export function looksLikeLength(value: string): boolean {
  const unit = LENGTH_UNITS.find((u) => value.endsWith(u));
  const withoutUnit = unit ? value.slice(0, value.length - unit.length) : value;
  if (withoutUnit !== '' && Number.isFinite(Number(withoutUnit))) return true;
  // calc()/clamp()/min()/max() over lengths, like color.rs.
  if (!['calc(', 'clamp(', 'min(', 'max('].some((f) => value.startsWith(f))) return false;
  return MATH_LENGTH_UNIT.test(value);
}

/** A digit directly followed by a length unit, not by more letters (color.rs `contains_number_with_unit`). */
const MATH_LENGTH_UNIT = /\d(?:px|rem|em|%|vh|vw|vmin|vmax|dvh|dvw|svh|svw|lvh|lvw|ch|ex|lh|cqw|cqh|cqi|cqb)(?![A-Za-z])/;

/** Size rather than color, for an arbitrary value: the type hint decides, else the shape (color.rs `is_length`). */
export function isLength(parsed: ParsedClass, value: string): boolean {
  switch (parsed.typeHint ?? null) {
    case null:
      return looksLikeLength(value);
    case 'length':
    case 'size':
    case 'line-width':
    case 'percentage':
    case 'number':
    case 'integer':
    case 'absolute-size':
    case 'relative-size':
      return true;
    default:
      return false;
  }
}
