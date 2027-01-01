/**
 * A copy of `resolvers/transform.rs`'s `native_resolve`. React Native's `transform` is an ordered
 * array (`[{ translateX: 16 }, { rotate: '45deg' }]`), so each utility gives one `"transform-op-*"`
 * declaration, and resolveStyle.ts builds the array. `transform-op-none` clears it.
 *
 * Not supported on native: `translate-z`, `scale-z`, `perspective`, `origin`, `transform-gpu` and
 * `transform-cpu`.
 */
import { decl, resolveNegatableSize, type Declaration } from '../shared';
import type { ParsedClass } from '../parser';
import type { ThemeConfig } from '../../theme';

/** `scale-150` is 1.5; `scale-[1.75]` is 1.75. A leading `-` mirrors (`-scale-x-100` is -1). */
function scaleFactor(parsed: ParsedClass): number | null {
  if (parsed.value === null || parsed.value.trim() === '') return null;
  const n = Number(parsed.value);
  if (!Number.isFinite(n)) return null;
  const factor = parsed.isArbitrary ? n : n / 100;
  return parsed.negative ? -factor : factor;
}

/** Non-arbitrary: `rotate-45` -> "45deg", negative-aware. Arbitrary: `rotate-[0.5turn]` -> as-is. */
function angle(parsed: ParsedClass): string | null {
  if (parsed.value === null) return null;
  if (parsed.isArbitrary) {
    if (!parsed.negative) return parsed.value;
    // -rotate-[30deg]: flip a plain angle's sign, else multiply by -1 (transform.rs).
    if (parsed.value.startsWith('-')) return parsed.value.slice(1);
    if (/^[\d.]/.test(parsed.value)) return `-${parsed.value}`;
    return `calc(${parsed.value} * -1)`;
  }
  const n = Number(parsed.value);
  if (!Number.isFinite(n)) return null;
  return `${parsed.negative ? -n : n}deg`;
}

export function resolveNative(parsed: ParsedClass, theme: ThemeConfig): Declaration[] | null {
  switch (parsed.utility) {
    case 'transform-none':
      return [decl('transform-op-none', '1')];
    // Both axes at once (`translate-4`, `-skew-3`); mirrors transform.rs.
    case 'translate': {
      // `translate-none`: no translation, like transform.rs.
      if (!parsed.isArbitrary && parsed.value === 'none') {
        return [decl('transform-op-translate-x', '0'), decl('transform-op-translate-y', '0')];
      }
      const v = resolveNegatableSize(theme, parsed);
      return v === null ? null : [decl('transform-op-translate-x', v), decl('transform-op-translate-y', v)];
    }
    case 'skew': {
      const deg = angle(parsed);
      return deg === null ? null : [decl('transform-op-skew-x', deg), decl('transform-op-skew-y', deg)];
    }
    case 'backface-visible':
      return [decl('backface-visibility', 'visible')];
    case 'backface-hidden':
      return [decl('backface-visibility', 'hidden')];
    case 'translate-x': {
      // Uses resolveNegatableSize so fractions work (`-translate-x-1/2`).
      const v = resolveNegatableSize(theme, parsed);
      return v === null ? null : [decl('transform-op-translate-x', v)];
    }
    case 'translate-y': {
      const v = resolveNegatableSize(theme, parsed);
      return v === null ? null : [decl('transform-op-translate-y', v)];
    }
    case 'scale': {
      // `scale-none`: the identity value, like transform.rs.
      if (!parsed.isArbitrary && parsed.value === 'none') {
        return [decl('transform-op-scale-x', '1'), decl('transform-op-scale-y', '1')];
      }
      const n = scaleFactor(parsed);
      return n === null ? null : [decl('transform-op-scale-x', `${n}`), decl('transform-op-scale-y', `${n}`)];
    }
    case 'scale-x': {
      const n = scaleFactor(parsed);
      return n === null ? null : [decl('transform-op-scale-x', `${n}`)];
    }
    case 'scale-y': {
      const n = scaleFactor(parsed);
      return n === null ? null : [decl('transform-op-scale-y', `${n}`)];
    }
    case 'rotate': {
      // `rotate-none`: the identity value, like transform.rs.
      if (!parsed.isArbitrary && parsed.value === 'none') return [decl('transform-op-rotate', '0deg')];
      const deg = angle(parsed);
      return deg === null ? null : [decl('transform-op-rotate', deg)];
    }
    case 'rotate-x': {
      const deg = angle(parsed);
      return deg === null ? null : [decl('transform-op-rotate-x', deg)];
    }
    case 'rotate-y': {
      const deg = angle(parsed);
      return deg === null ? null : [decl('transform-op-rotate-y', deg)];
    }
    case 'rotate-z': {
      const deg = angle(parsed);
      return deg === null ? null : [decl('transform-op-rotate-z', deg)];
    }
    case 'skew-x': {
      const deg = angle(parsed);
      return deg === null ? null : [decl('transform-op-skew-x', deg)];
    }
    case 'skew-y': {
      const deg = angle(parsed);
      return deg === null ? null : [decl('transform-op-skew-y', deg)];
    }
    default:
      return null;
  }
}
