/** A copy of `resolvers/effects.rs`'s native shadows only. The rest of effects.rs is web-only. */
import { decl, type Declaration } from '../shared';
import type { ParsedClass } from '../parser';

interface NativeShadow {
  offsetY: number;
  radius: number;
  opacity: number;
  elevation: number;
}

function nativeShadowValue(key: string): NativeShadow | null {
  switch (key) {
    // Tailwind v4.3's scale, like effects.rs: `sm` is the default shadow,
    // v3's `sm` is `xs`.
    case '2xs': return { offsetY: 1, radius: 0, opacity: 0.05, elevation: 1 };
    case 'xs': return { offsetY: 1, radius: 2, opacity: 0.05, elevation: 1 };
    case 'sm': return { offsetY: 1, radius: 3, opacity: 0.1, elevation: 2 };
    case 'DEFAULT': return { offsetY: 1, radius: 3, opacity: 0.1, elevation: 2 };
    case 'md': return { offsetY: 4, radius: 6, opacity: 0.1, elevation: 4 };
    case 'lg': return { offsetY: 10, radius: 15, opacity: 0.1, elevation: 8 };
    case 'xl': return { offsetY: 20, radius: 25, opacity: 0.1, elevation: 12 };
    case '2xl': return { offsetY: 25, radius: 50, opacity: 0.25, elevation: 16 };
    case 'none': return { offsetY: 0, radius: 0, opacity: 0, elevation: 0 };
    default: return null;
  }
}

/**
 * Gives flat declarations, including `shadow-offset-x` and `shadow-offset-y`, which resolveStyle.ts
 * merges into `shadowOffset: {width, height}`. Arbitrary `shadow-[...]` isn't supported.
 */
export function nativeShadowDeclarations(parsed: ParsedClass): Declaration[] | null {
  if (parsed.utility !== 'shadow' || parsed.isArbitrary) return null;
  const key = parsed.value ?? 'DEFAULT';
  const s = nativeShadowValue(key);
  if (s === null) return null;
  return [
    decl('shadow-color', '#000000'),
    decl('shadow-offset-x', '0'),
    decl('shadow-offset-y', String(s.offsetY)),
    decl('shadow-opacity', String(s.opacity)),
    decl('shadow-radius', String(s.radius)),
    decl('elevation', String(s.elevation)),
  ];
}
