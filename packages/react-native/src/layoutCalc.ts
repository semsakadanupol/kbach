/**
 * Makes percentage `calc()`, `min()`, `max()` and `clamp()` work on native (`w-[calc(100%-3rem)]`,
 * `w-[calc(100%/2)]`, `h-[min(50%,20rem)]`) by measuring the element's layout with `onLayout`. The
 * parent's size isn't known ahead of time.
 *
 * Every value is kept as `{ percent, px }`, meaning `percent% + px`, through the full calc grammar
 * (`+`, `-`, `*`, `/`, unary `-`, nested parentheses). `+` and `-` combine both parts. `*` and `/`
 * need one side to be a plain number, as in CSS. So `100%/2`, `(100%/2)-10px` and `100%-50%` all
 * work.
 *
 * Not supported: `50% * 50%`, dividing by a percentage, viewport units, and `var(...)`. Any of
 * these makes the whole expression `null`: reducing only part of it would give a wrong number.
 */
import { constantPx, evaluateCalc, splitTopLevelCommas, stripCall, type CalcOps } from './jsEngine/calc';

export interface PercentRelativeCalc {
  property: 'width' | 'height';
  /** e.g. 100 for `calc(100% - 3rem)`, or -100 for `calc(3rem - 100%)`. */
  percentCoefficient: number;
  /** Already signed — e.g. -48 for `- 3rem`, +16 for `+ 16px`. */
  constantPx: number;
}

/** What `calc()`, `min()`, `max()` and `clamp()` with a percentage all become. */
export interface PercentRelativeExpr {
  property: 'width' | 'height';
  resolve(basisPx: number): number;
}

/** `percent% + px` (see the top of this file). */
interface LinearValue {
  percent: number;
  px: number;
}

/** `+` and `-` combine both parts; `*` and `/` need one side to be a plain number, as in CSS. */
const LINEAR_OPS: CalcOps<LinearValue> = {
  number(n, unit) {
    if (unit === '%') return { percent: n, px: 0 };
    const px = constantPx(n, unit);
    return px === null ? null : { percent: 0, px };
  },
  add: (a, b) => ({ percent: a.percent + b.percent, px: a.px + b.px }),
  subtract: (a, b) => ({ percent: a.percent - b.percent, px: a.px - b.px }),
  multiply(a, b) {
    if (a.percent === 0) return { percent: b.percent * a.px, px: b.px * a.px };
    return b.percent === 0 ? { percent: a.percent * b.px, px: a.px * b.px } : null;
  },
  divide: (a, b) => (b.percent !== 0 || b.px === 0 ? null : { percent: a.percent / b.px, px: a.px / b.px }),
};

const PERCENT_TOKEN_OUTER_RE = /^(w|h)-\[(.+)\]$/;

/** `token` is a single whitespace-split class token, e.g. `w-[calc(100%-3rem)]`. */
export function parsePercentRelativeCalc(token: string): PercentRelativeCalc | null {
  const m = PERCENT_TOKEN_OUTER_RE.exec(token);
  if (!m) return null;
  const property = m[1] === 'w' ? 'width' : 'height';
  // Underscores become spaces, as in every arbitrary value. Nothing has done that yet at this
  // point.
  const inner = stripCall(m[2]!.replace(/_/g, ' ').trim(), 'calc');
  if (inner === null) return null;

  const result = evaluateCalc(inner, LINEAR_OPS);
  // No percentage at all: `reduceConstantMath` already handles that (resolveStyle.ts).
  if (result === null || result.percent === 0) return null;
  return { property, percentCoefficient: result.percent, constantPx: result.px };
}

/** `basisPx` is what 100% came to: the size measured with `onLayout` (reactiveElement.ts). */
export function resolvePercentRelativeCalc(basisPx: number, calc: PercentRelativeCalc): number {
  return (basisPx * calc.percentCoefficient) / 100 + calc.constantPx;
}

/**
 * `min()`, `max()` and `clamp()` with a percentage. Each argument goes through the same
 * `evaluateCalc`, so it can be a full expression (`min(50%-1rem,20rem)`). If any argument
 * fails, the result is `null`. Also `null` when no argument has a percentage: `reduceConstantMath`
 * already handles that.
 */
function parsePercentRelativeMinMaxClamp(token: string): PercentRelativeExpr | null {
  const m = PERCENT_TOKEN_OUTER_RE.exec(token);
  if (!m) return null;
  const property = m[1] === 'w' ? 'width' : 'height';
  const spaced = m[2]!.replace(/_/g, ' ');

  const kind = (['min', 'max', 'clamp'] as const).find((name) => stripCall(spaced, name) !== null);
  if (!kind) return null;
  const args = splitTopLevelCommas(stripCall(spaced, kind)!);
  if (kind === 'clamp' ? args.length !== 3 : args.length < 1) return null;

  const operands = args.map((arg) => evaluateCalc(arg, LINEAR_OPS));
  if (operands.some((operand) => operand === null)) return null;
  const resolved = operands as LinearValue[];
  if (resolved.every((operand) => operand.percent === 0)) return null;

  return {
    property,
    resolve(basisPx: number): number {
      const values = resolved.map((o) => (basisPx * o.percent) / 100 + o.px);
      if (kind === 'min') return Math.min(...values);
      if (kind === 'max') return Math.max(...values);
      const [min, preferred, max] = values as [number, number, number];
      return Math.max(min, Math.min(preferred, max));
    },
  };
}

/** One class: tries `calc()`, then `min()`, `max()` and `clamp()`. */
export function parsePercentRelativeExpr(token: string): PercentRelativeExpr | null {
  const calc = parsePercentRelativeCalc(token);
  if (calc) return { property: calc.property, resolve: (basisPx) => resolvePercentRelativeCalc(basisPx, calc) };
  return parsePercentRelativeMinMaxClamp(token);
}

// What parsePercentRelativeExpr accepts: `w-[...]` or `h-[...]` with a calc, min, max or clamp that
// has a `%`. `.*` rather than `[^)]*`, so nested parentheses (`w-[calc((100%/2)-10px)]`) match.
const PERCENT_SIZE_HINT_RE = /[wh]-\[(calc|min|max|clamp)\(.*%.*\)\]/;

/** A quick check before parsing every class. Too many matches only cost a parse; too few would drop the feature. */
export const mayUsePercentSize = (classes: string) => PERCENT_SIZE_HINT_RE.test(classes);

/** The percentage sizes among the classes: usually none, at most one for each property that counts. */
export const percentSizesIn = (classes: string): PercentRelativeExpr[] =>
  classes.split(/\s+/).flatMap((token) => parsePercentRelativeExpr(token) ?? []);

/**
 * The classes `percentSizesIn` doesn't read. resolveStyle() must never see the others: it would drop
 * them with a warning, not knowing they are handled another way.
 */
export const withoutPercentSizes = (classes: string): string =>
  classes
    .split(/\s+/)
    .filter((token) => token && parsePercentRelativeExpr(token) === null)
    .join(' ');
