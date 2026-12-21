/**
 * A copy of `resolve_utility_native` in resolvers/mod.rs: what resolves on React Native. Not the
 * full web engine: no grid, filters, backgrounds and gradients, web-only text features, or
 * interactivity. Transforms come from `./resolvers/transform.ts`'s `resolveNative`. Keep it in step
 * with `resolve_utility_native`.
 */
import { decl, resolvePercent, type Declaration } from './shared';
import * as layout from './resolvers/layout';
import * as spacing from './resolvers/spacing';
import * as border from './resolvers/border';
import * as color from './resolvers/color';
import * as typography from './resolvers/typography';
import { nativeShadowDeclarations } from './resolvers/effects';
import { resolveNative as resolveTransformNative } from './resolvers/transform';
import type { ParsedClass } from './parser';
import type { ThemeConfig } from '../theme';

/**
 * The first font name in a CSS font stack, without quotes. React Native's `fontFamily` takes one
 * name.
 */
function firstFontName(stack: string): string {
  const first = stack.split(',')[0] ?? stack;
  return first.trim().replace(/^["']|["']$/g, '');
}

/** `font-<name>` also resolves here, to the first font in the stack. */
function resolveTypographyNative(parsed: ParsedClass, theme: ThemeConfig): Declaration[] | null {
  switch (parsed.utility) {
    case 'font': {
      if (parsed.value === null) return null;
      if (parsed.isArbitrary) {
        if (typography.arbitraryFontIsWeight(parsed, parsed.value)) {
          // React Native takes the nine hundreds only (and no variables)
          const n = Number(parsed.value);
          return /^\d+$/.test(parsed.value) && n % 100 === 0 && n >= 100 && n <= 900 ? [decl('font-weight', parsed.value)] : null;
        }
        return [decl('font-family', firstFontName(parsed.value))];
      }
      const w = typography.fontWeight(parsed.value);
      if (w !== null) return [decl('font-weight', w)];
      const family = typography.fontFamilyValue(theme, parsed.value);
      return family === null ? null : [decl('font-family', firstFontName(family))];
    }
    case 'uppercase':
      return [decl('text-transform', 'uppercase')];
    case 'lowercase':
      return [decl('text-transform', 'lowercase')];
    case 'capitalize':
      return [decl('text-transform', 'capitalize')];
    case 'underline':
      return [decl('text-decoration-line', 'underline')];
    case 'line-through':
      return [decl('text-decoration-line', 'line-through')];
    case 'no-underline':
      return [decl('text-decoration-line', 'none')];
    case 'italic':
      return [decl('font-style', 'italic')];
    case 'not-italic':
      return [decl('font-style', 'normal')];
    default:
      return null;
  }
}

/** Numeric (`leading-6`) and arbitrary (`leading-[24px]`, `tracking-[0.5px]`) line-height/letter-spacing only — named keywords are excluded (cross-token, relative-unit values with no RN equivalent). */
function resolveLeadingTrackingNative(parsed: ParsedClass): Declaration[] | null {
  const value = parsed.value;
  if (value === null) return null;
  if (parsed.utility === 'leading') {
    if (parsed.isArbitrary) return [decl('line-height', value)];
    const v = typography.lineHeightSize(value);
    return v === null ? null : [decl('line-height', v)];
  }
  if (parsed.utility === 'tracking' && parsed.isArbitrary) {
    return [decl('letter-spacing', value)];
  }
  return null;
}

/**
 * Uses `color.colorValue`, so arbitrary colors and `/N` opacity work (`bg-orange-5/50` becomes an
 * `rgba(...)` string).
 */
function nativeHexColor(parsed: ParsedClass, theme: ThemeConfig): string | null {
  return color.colorValue(theme, parsed);
}

/**
 * "text-" is a size, an alignment or a color. An arbitrary value that looks like a length
 * (`text-[10px]`) is a size; anything else (`text-[#ff0000]`) is a color.
 */
function resolveTextNative(parsed: ParsedClass, theme: ThemeConfig): Declaration[] | null {
  if (!parsed.isArbitrary && parsed.value !== null) {
    const size = typography.textSize(parsed.value);
    if (size !== null) return [decl('font-size', size)];
    // `text-sm/6`: the size with its own line height
    const sized = typography.splitSizeLeading(parsed.value);
    if (sized !== null) {
      const lh = typography.sizeLeadingNative(sized[0], sized[1]);
      return lh === null ? null : [decl('font-size', sized[0]), decl('line-height', lh)];
    }
    const align = typography.textAlign(parsed.value);
    if (align !== null) return [decl('text-align', align)];
  } else if (parsed.isArbitrary && parsed.value !== null) {
    const leading = parsed.modifier ?? null;
    if (color.isLength(parsed, parsed.value)) {
      // `text-[14px]/[20px]`: the size with its line height
      if (leading === null) return [decl('font-size', parsed.value)];
      const lh = typography.sizeLeadingNative(parsed.value, leading);
      return lh === null ? null : [decl('font-size', parsed.value), decl('line-height', lh)];
    }
    if (leading !== null) return null;
  }
  const hex = nativeHexColor(parsed, theme);
  return hex === null ? null : [decl('color', hex)];
}

function resolveColorNative(parsed: ParsedClass, theme: ThemeConfig): Declaration[] | null {
  switch (parsed.utility) {
    case 'bg': {
      const hex = nativeHexColor(parsed, theme);
      return hex === null ? null : [decl('background-color', hex)];
    }
    case 'text':
      return resolveTextNative(parsed, theme);
    default:
      return null;
  }
}

/** RN's `opacity` style is a plain 0-1 number — trivially representable, unlike most of `effects::resolve`'s other web-only arms, so this is a dedicated native entry point rather than a forward to the (excluded) `effects` module wholesale. */
function resolveOpacityNative(parsed: ParsedClass): Declaration[] | null {
  if (parsed.utility !== 'opacity') return null;
  const v = resolvePercent(parsed);
  return v === null ? null : [decl('opacity', v)];
}

/** `object-cover` and the other four: how an `<Image>` fills its box. The positions are web only. */
function resolveObjectFitNative(parsed: ParsedClass): Declaration[] | null {
  if (parsed.value !== null) return null;
  const fit = parsed.utility.startsWith('object-') ? parsed.utility.slice(7) : null;
  return fit === 'contain' || fit === 'cover' || fit === 'fill' || fit === 'none' || fit === 'scale-down' ? [decl('object-fit', fit)] : null;
}

/**
 * `container`: the full width, with the config's `center` and `padding` (`extend.container`). The
 * max-width steps are web only: in an app, the screen is the width. A padding per screen size
 * (`{ DEFAULT: '1rem', md: '2rem' }`) uses its `DEFAULT`.
 */
function resolveContainerNative(parsed: ParsedClass, theme: ThemeConfig): Declaration[] | null {
  if (parsed.utility !== 'container' || parsed.value !== null) return null;
  const config = theme.container ?? {};
  const out = [decl('width', '100%')];
  if (config.center) out.push(decl('margin-left', 'auto'), decl('margin-right', 'auto'));
  const padding: unknown = config.padding;
  const pad = typeof padding === 'string' ? padding : typeof padding === 'object' && padding !== null ? (padding as Record<string, unknown>).DEFAULT : undefined;
  if (typeof pad === 'string') out.push(decl('padding-left', pad), decl('padding-right', pad));
  return out;
}

export function resolveUtilityNative(parsed: ParsedClass, theme: ThemeConfig): Declaration[] | null {
  return (
    resolveContainerNative(parsed, theme) ??
    resolveObjectFitNative(parsed) ??
    layout.resolveFlex(parsed, false) ??
    layout.resolve(parsed, theme) ??
    spacing.resolve(parsed, theme) ??
    border.resolve(parsed, theme) ??
    resolveColorNative(parsed, theme) ??
    resolveLeadingTrackingNative(parsed) ??
    resolveTypographyNative(parsed, theme) ??
    resolveOpacityNative(parsed) ??
    nativeShadowDeclarations(parsed) ??
    resolveTransformNative(parsed, theme)
  );
}
