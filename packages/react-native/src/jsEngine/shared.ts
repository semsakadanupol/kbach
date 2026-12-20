/** Port of `resolvers/mod.rs`'s shared helpers (`decl`, `resolve_length`, `resolve_percent`). */
import type { ParsedClass } from './parser';
import type { ThemeConfig } from '../theme';

export interface Declaration {
  property: string;
  value: string;
}

export function decl(property: string, value: string): Declaration {
  return { property, value };
}

/** A spacing step: `theme.spacing` first, then Tailwind v4's formula, n × 4px. */
function spacingPx(theme: ThemeConfig, value: string): number | undefined {
  const fromTable = theme.spacing[value];
  if (fromTable !== undefined) return fromTable;
  // Tailwind's one named non-formula step: `p-px`, `-mt-px`, `h-px`, … = 1px.
  if (value === 'px') return 1;
  const n = Number(value);
  return Number.isFinite(n) && value.trim() !== '' ? n * 4 : undefined;
}

/**
 * A length from the spacing scale, or arbitrary. "full" and "auto" are keywords; both work on
 * native.
 */
export function resolveLength(theme: ThemeConfig, parsed: ParsedClass): string | null {
  // Utilities that use this helper have no negative form, so "-p-4" doesn't resolve.
  if (parsed.negative) return null;
  const value = parsed.value;
  if (value === null) return null;
  if (parsed.isArbitrary) return value;
  if (value === 'full') return '100%';
  if (value === 'auto') return 'auto';
  const px = spacingPx(theme, value);
  return px === undefined ? null : `${px}px`;
}

/**
 * `resolveLength`, but allowing a leading "-" ("-mt-4"). Used by margin and inset.
 *
 * An arbitrary value can take it too: `-mt-[10px]` is `calc(10px * -1)`, which native reduces to
 * `-10`. "full" and "auto" have no negative form.
 */
export function resolveNegatableLength(theme: ThemeConfig, parsed: ParsedClass): string | null {
  if (!parsed.negative) return resolveLength(theme, parsed);
  if (parsed.isArbitrary) {
    const value = parsed.value;
    return value === null ? null : `calc(${value} * -1)`;
  }
  const value = parsed.value;
  if (value === null) return null;
  const px = spacingPx(theme, value);
  if (px === undefined) return null;
  if (px === 0) return '0px';
  return `-${px}px`;
}

/** `w-1/2`, `h-2/3`, `top-1/2` fractions -> a percentage. */
export function fractionPercent(value: string): string | null {
  const slashIdx = value.indexOf('/');
  if (slashIdx === -1) return null;
  const numStr = value.slice(0, slashIdx);
  const denStr = value.slice(slashIdx + 1);
  const num = Number(numStr);
  const den = Number(denStr);
  if (!Number.isFinite(num) || !Number.isFinite(den) || numStr.trim() === '' || denStr.trim() === '') return null;
  if (den === 0) return null;
  const pct = (num / den) * 100;
  const formatted = pct.toFixed(6);
  const trimmed = formatted.replace(/0+$/, '').replace(/\.$/, '');
  return `${trimmed}%`;
}

/**
 * `resolveNegatableLength` plus fractions, for top, right, bottom, left, inset and start/end:
 * `top-1/2`, `-inset-1/3`, as in `absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2`.
 */
export function resolveNegatableSize(theme: ThemeConfig, parsed: ParsedClass): string | null {
  if (!parsed.isArbitrary && parsed.value !== null) {
    // `-top-full`, `-translate-x-full`: -100% (only this inset/translate family; mirrors mod.rs).
    if (parsed.negative && parsed.value === 'full') return '-100%';
    const pct = fractionPercent(parsed.value);
    if (pct !== null) return parsed.negative ? `-${pct}` : pct;
  }
  return resolveNegatableLength(theme, parsed);
}

/** Resolves a 0-100 percentage utility value to a 0-1 decimal string. Arbitrary values pass through as-is. */
/**
 * Flips a value's sign, for a leading `-` on values that aren't spacing lengths
 * (`-outline-offset-2`). A number flips; anything else is multiplied by -1.
 */
export function negate(value: string): string {
  const numeric = (v: string) => /^[\d.]/.test(v);
  if (value.startsWith('-')) return numeric(value.slice(1)) ? value.slice(1) : `calc(${value} * -1)`;
  return numeric(value) ? `-${value}` : `calc(${value} * -1)`;
}

export function resolvePercent(parsed: ParsedClass): string | null {
  // No negative opacity, as in the Rust engine.
  if (parsed.negative) return null;
  const value = parsed.value;
  if (value === null) return null;
  if (parsed.isArbitrary) return value;
  const pct = Number(value);
  if (!Number.isFinite(pct) || value.trim() === '') return null;
  return String(pct / 100);
}
