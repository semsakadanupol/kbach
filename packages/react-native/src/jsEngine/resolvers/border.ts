/**
 * A copy of `resolvers/border.rs`'s `resolve`. Ring and outline give CSS properties React Native
 * doesn't know; it ignores them with a warning, as with the Rust engine.
 */
import { colorValue, isLength } from './color';
import { decl, negate, resolveLength, type Declaration } from '../shared';
import type { ParsedClass } from '../parser';
import type { ThemeConfig } from '../../theme';

function radiusSize(key: string): string | null {
  switch (key) {
    case 'none': return '0px';
    // Tailwind v4.3's radius scale: `sm` is 0.25rem (v3's 0.125rem is `xs`).
    case 'xs': return '0.125rem';
    case 'sm': return '0.25rem';
    case 'md': return '0.375rem';
    case 'lg': return '0.5rem';
    case 'xl': return '0.75rem';
    case '2xl': return '1rem';
    case '3xl': return '1.5rem';
    case '4xl': return '2rem';
    case 'full': return '9999px';
    default: return null;
  }
}

/**
 * A number border width (`border-2`, `border-t-4`, `border-x-8`) is that many px, not a spacing
 * step.
 */
function borderWidthPx(parsed: ParsedClass): string | null {
  if (parsed.negative || parsed.isArbitrary || parsed.value === null) return null;
  const n = Number(parsed.value);
  return Number.isFinite(n) && n >= 0 && parsed.value.trim() !== '' ? `${n}px` : null;
}

const BORDER_STYLES = new Set(['solid', 'dashed', 'dotted', 'double', 'hidden', 'none']);

/** The sides of `border-t`, `border-x` and the rest. */
const SIDES: Record<string, string[]> = {
  t: ['border-top'],
  r: ['border-right'],
  b: ['border-bottom'],
  l: ['border-left'],
  x: ['border-left', 'border-right'],
  y: ['border-top', 'border-bottom'],
};

function borderValue(theme: ThemeConfig, parsed: ParsedClass): Declaration[] | null {
  if (!parsed.isArbitrary && parsed.value !== null) {
    // `border-t`, `border-x`: 1px solid on those sides
    const sides = Object.prototype.hasOwnProperty.call(SIDES, parsed.value) ? SIDES[parsed.value]! : [];
    if (sides.length) {
      const widths = sides.map((side) => decl(`${side}-width`, '1px'));
      const styles = sides.map((side) => decl(`${side}-style`, 'solid'));
      return [...widths, ...styles];
    }
    if (parsed.value === 'collapse') return [decl('border-collapse', 'collapse')];
    if (parsed.value === 'separate') return [decl('border-collapse', 'separate')];
  }
  return borderOn(['border'], theme, parsed);
}

/** A width, a style or a color, on each of `sides` (`border`, or `border-left` and `border-right`). */
function borderOn(sides: string[], theme: ThemeConfig, parsed: ParsedClass): Declaration[] | null {
  const { value } = parsed;
  if (value === null) return null;
  const onEachSide = (what: 'width' | 'style' | 'color', setTo: string | null) =>
    setTo === null ? null : sides.map((side) => decl(`${side}-${what}`, setTo));

  if (parsed.isArbitrary) {
    // A length is a width; anything else is a color.
    return isLength(parsed, value) ? onEachSide('width', value) : onEachSide('color', colorValue(theme, parsed));
  }
  if (Number.isFinite(Number(value)) && value.trim() !== '') return onEachSide('width', borderWidthPx(parsed));
  if (BORDER_STYLES.has(value)) return onEachSide('style', value);
  return onEachSide('color', colorValue(theme, parsed));
}

/** The corners each side or corner name rounds. */
function radiusProperties(side: string): string[] | null {
  switch (side) {
    case 't': return ['border-top-left-radius', 'border-top-right-radius'];
    case 'r': return ['border-top-right-radius', 'border-bottom-right-radius'];
    case 'b': return ['border-bottom-right-radius', 'border-bottom-left-radius'];
    case 'l': return ['border-top-left-radius', 'border-bottom-left-radius'];
    case 'tl': return ['border-top-left-radius'];
    case 'tr': return ['border-top-right-radius'];
    case 'br': return ['border-bottom-right-radius'];
    case 'bl': return ['border-bottom-left-radius'];
    default: return null;
  }
}

function resolveRadiusValue(theme: ThemeConfig, parsed: ParsedClass): string | null {
  if (!parsed.isArbitrary && parsed.value !== null) {
    const size = radiusSize(parsed.value);
    if (size !== null) return size;
  }
  return resolveLength(theme, parsed);
}

function resolveRadiusSide(theme: ThemeConfig, parsed: ParsedClass, side: string): Declaration[] | null {
  const properties = radiusProperties(side);
  if (properties === null) return null;
  const value = resolveRadiusValue(theme, parsed);
  if (value === null) return null;
  return properties.map((p) => decl(p, value));
}

const OUTLINE_STYLES = ['solid', 'dashed', 'dotted', 'double'];

/** Any whole number of px (`outline-3`), as in Tailwind v4 — mirrors border.rs's `whole_px`. */
function outlineWidthValue(key: string): string | null {
  return /^\d+$/.test(key) ? `${Number(key)}px` : null;
}

function outlineValue(theme: ThemeConfig, parsed: ParsedClass): Declaration[] | null {
  const value = parsed.value;
  if (value === null) return null;
  if (parsed.isArbitrary) {
    // A length is a width; anything else is a color.
    if (isLength(parsed, value)) return [decl('outline-width', value)];
    const color = colorValue(theme, parsed);
    return color === null ? null : [decl('outline-color', color)];
  }
  const w = outlineWidthValue(value);
  if (w !== null) return [decl('outline-width', w)];
  if (OUTLINE_STYLES.includes(value)) return [decl('outline-style', value)];
  const color = colorValue(theme, parsed);
  return color === null ? null : [decl('outline-color', color)];
}

/** Negatable (`-outline-offset-2`), like border.rs. */
function outlineOffsetValue(parsed: ParsedClass): Declaration[] | null {
  const value = parsed.value;
  if (value === null) return null;
  const v = parsed.isArbitrary ? value : outlineWidthValue(value);
  if (v === null) return null;
  return [decl('outline-offset', parsed.negative ? negate(v) : v)];
}

// (No ring helpers: rings are web-only on native, see the 'ring' case below.)

const RADIUS_SIDES = new Set(['t', 'r', 'b', 'l', 'tl', 'tr', 'br', 'bl']);

export function resolve(parsed: ParsedClass, theme: ThemeConfig): Declaration[] | null {
  switch (parsed.utility) {
    case 'border':
      if (parsed.value === null) return [decl('border-width', '1px'), decl('border-style', 'solid')];
      return borderValue(theme, parsed);
    case 'border-t':
    case 'border-r':
    case 'border-b':
    case 'border-l':
    case 'border-x':
    case 'border-y':
      return borderOn(SIDES[parsed.utility.slice('border-'.length)]!, theme, parsed);
    case 'rounded': {
      if (parsed.value === null) return [decl('border-radius', '0.25rem')];
      const value = parsed.value;
      if (!parsed.isArbitrary) {
        const size = radiusSize(value);
        if (size !== null) return [decl('border-radius', size)];
      }
      const v = resolveLength(theme, parsed);
      return v === null ? null : [decl('border-radius', v)];
    }
    // Rings are web-only (a var()-composed CSS box-shadow React Native can't
    // parse) — same as resolvers/mod.rs's native dispatcher.
    case 'ring':
    case 'ring-offset':
      return null;
    // Outlines, as the Rust engine gives them once `var()` declarations are removed: bare `outline`
    // is 1px wide, `outline-none` is outline-style: none, `outline-hidden` keeps only its offset.
    case 'outline':
      if (parsed.value === null) return [decl('outline-width', '1px')];
      if (parsed.value === 'none') return [decl('outline-style', 'none')];
      if (!parsed.isArbitrary && parsed.value === 'hidden') return [decl('outline-offset', '2px')];
      return outlineValue(theme, parsed);
    case 'outline-offset':
      return outlineOffsetValue(parsed);
    default:
      if (parsed.utility.startsWith('rounded-') && RADIUS_SIDES.has(parsed.utility.slice('rounded-'.length))) {
        return resolveRadiusSide(theme, parsed, parsed.utility.slice('rounded-'.length));
      }
      return null;
  }
}
