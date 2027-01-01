/**
 * A copy of `packages/core-engine/src/parser.rs`'s `parse_class`: splits one class
 * ("dark:hover:!bg-[#6366f1]") into variants, utility, value and important flag. Used by the JS
 * engine, for Expo Go, which can't load WASM or a native module.
 *
 * Keep it in step with parser.rs. The order of `VALUE_PREFIXES` matters: a longer prefix ("gap-x-")
 * must come before a shorter one it starts with ("gap-").
 */

/** Utility prefixes (including their trailing "-") that take a value after the dash. */
const VALUE_PREFIXES: readonly string[] = [
  'bg-opacity-', 'text-opacity-', 'bg-blend-', 'text-shadow-', 'bg-', 'text-',
  'border-x-', 'border-y-', 'border-t-', 'border-r-', 'border-b-', 'border-l-', 'border-',
  'caret-', 'accent-', 'fill-', 'stroke-width-', 'stroke-',
  'resize-', 'touch-', 'will-change-',
  'scroll-mx-', 'scroll-my-', 'scroll-mt-', 'scroll-mr-', 'scroll-mb-', 'scroll-ml-', 'scroll-m-',
  'scroll-px-', 'scroll-py-', 'scroll-pt-', 'scroll-pr-', 'scroll-pb-', 'scroll-pl-', 'scroll-p-',
  'px-', 'py-', 'pt-', 'pr-', 'pb-', 'pl-', 'p-',
  'mx-', 'my-', 'mt-', 'mr-', 'mb-', 'ml-', 'm-',
  'gap-x-', 'gap-y-', 'gap-',
  'min-w-', 'max-w-', 'w-',
  'min-h-', 'max-h-', 'h-',
  'size-', 'basis-',
  'rounded-tl-', 'rounded-tr-', 'rounded-br-', 'rounded-bl-',
  'rounded-t-', 'rounded-r-', 'rounded-b-', 'rounded-l-', 'rounded-',
  'ring-offset-', 'ring-', 'outline-offset-', 'outline-', 'shadow-', 'opacity-',
  'duration-', 'delay-', 'ease-', 'cursor-', 'mix-blend-', 'animate-',
  'leading-', 'tracking-', 'font-', 'align-',
  'z-', 'inset-x-', 'inset-y-', 'inset-', 'top-', 'right-', 'bottom-', 'left-', 'start-', 'end-',
  'overflow-x-', 'overflow-y-', 'overscroll-x-', 'overscroll-y-', 'overscroll-', 'aspect-',
  'divide-color-', 'space-x-', 'space-y-',
  'flex-', 'grow-', 'shrink-', 'order-',
  'grid-cols-', 'grid-rows-', 'grid-flow-', 'auto-cols-', 'auto-rows-',
  'col-span-', 'col-start-', 'col-end-', 'col-',
  'row-span-', 'row-start-', 'row-end-', 'row-',
  'place-items-', 'place-content-', 'place-self-', 'justify-items-', 'justify-self-',
  'scale-x-', 'scale-y-', 'scale-z-', 'scale-',
  'rotate-x-', 'rotate-y-', 'rotate-z-', 'rotate-',
  // Bare 'translate-'/'skew-' (both axes) after their per-axis forms, same
  // longer-before-shorter rule as resolvers/parser.rs.
  'translate-x-', 'translate-y-', 'translate-z-', 'translate-', 'skew-x-', 'skew-y-', 'skew-',
  'perspective-origin-', 'perspective-', 'origin-',
  'blur-', 'brightness-', 'contrast-', 'grayscale-', 'hue-rotate-',
  'invert-', 'saturate-', 'sepia-', 'drop-shadow-', 'filter-',
  'backdrop-blur-', 'backdrop-brightness-', 'backdrop-contrast-',
  'backdrop-grayscale-', 'backdrop-hue-rotate-', 'backdrop-invert-',
  'backdrop-opacity-', 'backdrop-saturate-', 'backdrop-sepia-', 'backdrop-filter-',
  'decoration-', 'underline-offset-', 'indent-',
  'from-', 'via-', 'to-',
];

/**
 * The utility name of an arbitrary property (`[mask-type:luminance]`). React Native has no use for
 * one; it's here so this parser gives the same as parser.rs.
 */
export const ARBITRARY_PROPERTY_SENTINEL = '[arbitrary-property]';

export interface ParsedClass {
  /** Modifier chain in source order, e.g. ["dark", "hover"] for "dark:hover:bg-blue-6". */
  modifiers: string[];
  /** Base utility name, e.g. "bg", "p", "flex", "items-center". */
  utility: string;
  /** Value after the utility's "-", e.g. "blue-6", "4", or a raw arbitrary value with its brackets stripped. */
  value: string | null;
  /** True if `value` came from bracket syntax (`bg-[#6366f1]`) rather than a named theme-scale lookup. */
  isArbitrary: boolean;
  /**
   * A type hint taken off the front of an arbitrary value (`text-[length:var(--x)]` has value
   * `var(--x)`, hint `length`).
   */
  typeHint?: string | null;
  /** True if the token had a leading "!" (after its modifier chain). */
  important: boolean;
  /**
   * True when the class starts with "-" (after variants and "!"), as in "-mt-4". Only the resolvers
   * that allow negatives use it.
   */
  negative: boolean;
  /** The full original token text, unmodified. */
  original: string;
  /**
   * The text after the `/` of an arbitrary value when it isn't an opacity: the line height of
   * `text-[14px]/[20px]` (`[20px]`). Only `text-` keeps one.
   */
  modifier?: string | null;
}

/** Refuses `{`, `}` and `;`, which could add CSS of their own. */
function isSafeArbitraryValue(value: string): boolean {
  return !value.includes('{') && !value.includes('}') && !value.includes(';');
}

/**
 * A copy of parser.rs's `normalize_math_whitespace`: puts spaces around a binary `+` or `-` and
 * leaves a sign attached. Native doesn't need it, but it keeps the parsed value the same as Rust's.
 */
function normalizeMathWhitespace(raw: string): string {
  if (!(raw.startsWith('calc(') || raw.startsWith('min(') || raw.startsWith('max(') || raw.startsWith('clamp('))) {
    return raw;
  }

  const chars = Array.from(raw);
  let out = '';
  let i = 0;
  // True when the last character can end a value (a digit, unit, `%` or `)`), so a `+` or `-` next
  // is binary.
  let prevEndsValue = false;
  // True inside a word that starts with a letter (`safe-area-inset-bottom`, not `10px`): a `-` there is part of it.
  let inWord = false;

  while (i < chars.length) {
    const c = chars[i]!;

    // `var(` — copy through verbatim up to its matching `)`, untouched,
    // rather than reading its contents as arithmetic at all.
    if (c === 'v' && chars[i + 1] === 'a' && chars[i + 2] === 'r' && chars[i + 3] === '(') {
      const start = i;
      let depth = 0;
      while (i < chars.length) {
        if (chars[i] === '(') depth++;
        else if (chars[i] === ')') {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
        i++;
      }
      out += chars.slice(start, i).join('');
      prevEndsValue = true;
      continue;
    }

    if (c === '-' && inWord && /[A-Za-z0-9]/.test(chars[i + 1] ?? '')) {
      out += c; // `safe-area`: the word goes on
    } else if (c === '+' || c === '-') {
      inWord = false;
      if (prevEndsValue) {
        out += ` ${c} `;
        i++;
        // Don't double up if the author already wrote spacing (or
        // underscores, already converted to spaces above).
        while (i < chars.length && /\s/.test(chars[i]!)) i++;
        prevEndsValue = false;
        continue;
      }
      out += c; // unary — glued to the number that follows
      prevEndsValue = false;
    } else if (c === '(' || c === ',') {
      out += c;
      if (c === ',') out += ' ';
      prevEndsValue = false;
      inWord = false;
    } else if (c === ')') {
      out += c;
      prevEndsValue = true;
      inWord = false;
    } else if (/\s/.test(c)) {
      // Other whitespace means nothing to CSS, so it's dropped.
    } else if (c === '*' || c === '/') {
      out += c;
      prevEndsValue = false; // `2*-3`/`2/-3` — the sign stays unary
      inWord = false;
    } else {
      // A digit, unit letter, or '%' — anything else that can end a value.
      if (!prevEndsValue) inWord = /\p{L}/u.test(c);
      out += c;
      prevEndsValue = true;
    }
    i++;
  }
  return out;
}

/** The type hints Tailwind CSS accepts at the start of an arbitrary value (parser.rs `TYPE_HINTS`). */
const TYPE_HINTS = new Set([
  'color', 'length', 'size', 'line-width', 'percentage', 'number', 'integer', 'image', 'url', 'position',
  'bg-size', 'family-name', 'generic-name', 'absolute-size', 'relative-size', 'angle', 'shadow', 'any',
]);

/**
 * A `[…]` or `(…)` modifier after a `/` (`text-sm/[20px]`, `text-sm/(--lh)`): its CSS value, with
 * underscores as spaces and unsafe text refused. Null otherwise.
 */
export function arbitraryModifier(modifier: string): string | null {
  const bracketed = parenVarShorthand(modifier) ?? modifier;
  if (!(bracketed.length > 2 && bracketed.startsWith('[') && bracketed.endsWith(']'))) return null;
  const raw = bracketed.slice(1, -1);
  if (!isSafeArbitraryValue(raw)) return null;
  return normalizeMathWhitespace(raw.replace(/_/g, ' '));
}

/** `length:var(--x)` -> ['length', 'var(--x)']; no known hint -> [null, raw]. */
function splitTypeHint(raw: string): [string | null, string] {
  const i = raw.indexOf(':');
  if (i > 0 && i < raw.length - 1 && TYPE_HINTS.has(raw.slice(0, i))) return [raw.slice(0, i), raw.slice(i + 1)];
  return [null, raw];
}

/**
 * `(--gap)` -> `[var(--gap)]`, `(length:--x)` -> `[length:var(--x)]`, `(--b)/50` -> `[var(--b)]/50`
 * (parser.rs `paren_var_shorthand`).
 */
function parenVarShorthand(value: string): string | null {
  const m = /^\((?:([a-z-]+):)?--([A-Za-z0-9_-]+)\)(\/.*)?$/.exec(value);
  if (!m) return null;
  const [, hint, name, tail = ''] = m;
  if (hint !== undefined && !TYPE_HINTS.has(hint)) return null;
  return hint ? `[${hint}:var(--${name})]${tail}` : `[var(--${name})]${tail}`;
}

/**
 * `[#c7a25d]/40` -> ['[#c7a25d]', '40']; `[14px]/[20px]` -> ['[14px]', '[20px]']. Splits at the `/`
 * right after the first closing bracket, so a slash inside brackets is kept.
 */
function splitBracketModifier(value: string): [string, string | null] {
  if (!value.startsWith('[')) return [value, null];
  let depth = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === '[') depth += 1;
    else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        const after = value.slice(i + 1);
        return after.startsWith('/') && after.length > 1 ? [value.slice(0, i + 1), after.slice(1)] : [value, null];
      }
    }
  }
  return [value, null];
}

/**
 * An opacity modifier: a 0-1 fraction (`/50` is 0.5, `/2.5` is 0.025, `/[0.37]`, `/[37%]`), or a
 * CSS value for runtime (`/(--o)`, `/[calc(…)]`).
 */
export type Alpha = { fraction: number } | { raw: string };

/** A number without float noise: 57, not 56.99999999999999 (parser.rs `trim_number`). */
export function trimNumber(n: number): string {
  return `${Math.round(n * 1_000_000) / 1_000_000}`;
}

/** parser.rs `parse_alpha`; null for anything that isn't an opacity (`[20px]`, `150`). */
export function parseAlpha(modifier: string): Alpha | null {
  const raw = arbitraryModifier(modifier);
  if (raw !== null) {
    if (raw.endsWith('%')) {
      const n = strictNumber(raw.slice(0, -1));
      return n !== null && n >= 0 && n <= 100 ? { fraction: n / 100 } : null;
    }
    const n = strictNumber(raw);
    if (n !== null) return n >= 0 && n <= 1 ? { fraction: n } : null;
    return raw.startsWith('var(') || raw.startsWith('calc(') ? { raw } : null;
  }
  if (!/^(?:\d+\.?\d*|\.\d+)$/.test(modifier)) return null;
  const n = Number(modifier);
  return n <= 100 ? { fraction: n / 100 } : null;
}

/** A plain decimal number, the shapes Rust's `f64::from_str` takes here; null otherwise. */
function strictNumber(text: string): number | null {
  return /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
}

/**
 * Tailwind v4's functions inside an arbitrary value, as plain CSS: `--spacing(4)` is `16px`,
 * `--alpha(red / 50%)` is a `color-mix()`.
 */
function expandThemeFunctions(raw: string): string {
  if (!raw.includes('--spacing(') && !raw.includes('--alpha(')) return raw;
  let out = '';
  let rest = raw;
  for (;;) {
    const found = (['--spacing(', '--alpha('] as const)
      .map((name) => ({ name, at: rest.indexOf(name) }))
      .filter((f) => f.at !== -1)
      .sort((a, b) => a.at - b.at)[0];
    if (found === undefined) break;
    const argsFrom = found.at + found.name.length;
    let depth = 1;
    let close = -1;
    for (let i = argsFrom; i < rest.length; i++) {
      if (rest[i] === '(') depth += 1;
      else if (rest[i] === ')') {
        depth -= 1;
        if (depth === 0) {
          close = i;
          break;
        }
      }
    }
    if (close === -1) break;
    const arg = expandThemeFunctions(rest.slice(argsFrom, close).trim());
    out += rest.slice(0, found.at);
    if (found.name === '--spacing(') {
      const n = strictNumber(arg);
      out += n !== null ? `${trimNumber(n * 4)}px` : `calc(4px * ${arg})`;
    } else {
      const slash = arg.lastIndexOf('/');
      if (slash === -1) {
        out += arg;
      } else {
        const color = arg.slice(0, slash).trim();
        const alpha = arg.slice(slash + 1).trim();
        const fraction = strictNumber(alpha);
        const amount = fraction === null ? alpha : `${trimNumber(fraction * 100)}%`;
        out += `color-mix(in srgb, ${color} ${amount}, transparent)`;
      }
    }
    rest = rest.slice(close + 1);
  }
  return out + rest;
}

/** Also `var(`, which may hold a color. */
const COLOR_FUNCTION = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|var)\(/;

/** Hex, a color function, var(), or a bare word (parser.rs `looks_like_color`). */
function looksLikeColor(value: string): boolean {
  return value.startsWith('#') || COLOR_FUNCTION.test(value) || /^[A-Za-z]+$/.test(value);
}

/** rgba() for #rgb/#rrggbb with a known alpha, color-mix() otherwise (parser.rs `color_with_opacity`). */
export function colorWithOpacity(color: string, alpha: Alpha): string {
  const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(color);
  if (m && 'fraction' in alpha) {
    const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return `rgba(${r},${g},${b},${trimNumber(alpha.fraction)})`;
  }
  const amount = 'fraction' in alpha ? `${trimNumber(alpha.fraction * 100)}%` : alpha.raw;
  return `color-mix(in srgb, ${color} ${amount}, transparent)`;
}

/**
 * Splits on ':' except inside `[...]`. Exported so stateVariants.ts splits variants the same way.
 */
export function splitRespectingBrackets(token: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    // Parentheses too: the `:` in `text-(length:--size)` is a type hint.
    if (ch === '[' || ch === '(') depth += 1;
    else if (ch === ']' || ch === ')') depth -= 1;
    else if (ch === ':' && depth <= 0) {
      parts.push(token.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(token.slice(start));
  return parts;
}

export function parseClass(token: string): ParsedClass {
  const modifiers = splitRespectingBrackets(token);
  let base = modifiers.pop() ?? token;

  // `!p-4`, and Tailwind v4's `p-4!` (important at the end).
  const important = base.startsWith('!') || (base.length > 1 && base.endsWith('!'));
  if (base.startsWith('!')) {
    base = base.slice(1);
  } else if (important) {
    base = base.slice(0, -1);
  }

  // A leading "-" ("-mt-4"). No utility name starts with "-", so removing it is safe.
  const negative = base.startsWith('-');
  if (negative) {
    base = base.slice(1);
  }

  // The class with no value (`flex`). The forms below fill in the rest.
  const plain: ParsedClass = {
    modifiers,
    utility: base,
    value: null,
    isArbitrary: false,
    important,
    negative,
    original: token,
  };

  // Checked before the prefixes since no prefix starts with `[`.
  const property = parseArbitraryProperty(inBrackets(base));
  if (property !== null) {
    return { ...plain, utility: ARBITRARY_PROPERTY_SENTINEL, value: property, isArbitrary: true };
  }

  for (const prefix of VALUE_PREFIXES) {
    if (!base.startsWith(prefix)) continue;
    const written = base.slice(prefix.length);
    if (written === '') continue;
    // `p-(--gap)` -> `p-[var(--gap)]`, and split off the modifier after an arbitrary value (an
    // opacity, `bg-[#c7a25d]/40`, or a line height, `text-[14px]/[20px]`).
    const [value, tail] = splitBracketModifier(parenVarShorthand(written) ?? written);
    const utility = prefix.slice(0, -1);

    const raw = inBrackets(value);
    if (raw === null) {
      // a named value keeps its own /opacity (`bg-blue-6/50`)
      return { ...plain, utility, value: tail === null ? value : `${value}/${tail}` };
    }
    const arbitrary = parseArbitraryValue(prefix, raw, tail);
    if (arbitrary !== null) return { ...plain, utility, ...arbitrary, isArbitrary: true };
    // Not usable here: a shorter prefix further on might still match.
  }

  return plain;
}

/** `[x]` gives `x`. */
function inBrackets(text: string): string | null {
  return text.length >= 2 && text.startsWith('[') && text.endsWith(']') ? text.slice(1, -1) : null;
}

/** An arbitrary value's text as CSS: see parser.rs's `readable_value`. */
const readableValue = (raw: string) => normalizeMathWhitespace(expandThemeFunctions(raw.replace(/_/g, ' ')));

/** The inside of `[prop:value]`, its value made ready for CSS. */
function parseArbitraryProperty(raw: string | null): string | null {
  const colon = raw?.indexOf(':') ?? -1;
  if (raw === null || colon === -1 || !isSafeArbitraryValue(raw)) return null;
  const property = raw.slice(0, colon);
  const value = raw.slice(colon + 1);
  return property && value ? `${property}:${readableValue(value)}` : null;
}

/**
 * The inside of a utility's brackets, with `tail`, the modifier after them. `null` for an unsafe
 * value, or a modifier the value can't take.
 */
function parseArbitraryValue(
  prefix: string,
  raw: string,
  tail: string | null,
): Pick<ParsedClass, 'value' | 'typeHint' | 'modifier'> | null {
  if (!isSafeArbitraryValue(raw)) return null;
  const [typeHint, value] = splitTypeHint(readableValue(raw));
  if (tail === null) return { value, typeHint, modifier: null };

  const isColor = typeHint === null ? looksLikeColor(value) : typeHint === 'color';
  const alpha = isColor ? parseAlpha(tail) : null;
  if (alpha !== null) return { value: colorWithOpacity(value, alpha), typeHint: 'color', modifier: null };
  // `text-[14px]/[20px]`: the size's line height
  if (prefix === 'text-') return { value, typeHint, modifier: tail };
  // Only a color takes an opacity; `w-[10px]/50` resolves to nothing.
  return null;
}
