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

/** Common shape any percentage-relative expression (`calc()`, `min()`, `max()`, `clamp()`) reduces to — see `parsePercentRelativeExpr`'s own doc comment. */
export interface PercentRelativeExpr {
  property: 'width' | 'height';
  resolve(basisPx: number): number;
}

/** `percent% + px` — see this file's own top doc comment for the full reasoning. */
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
  // No percentage at all — already handled correctly and more cheaply by
  // reduceConstantMath directly (see nativeBridge.ts's rnStyleValue).
  if (result === null || result.percent === 0) return null;
  return { property, percentCoefficient: result.percent, constantPx: result.px };
}

/** `basisPx` is the element's own measured size for `calc.property` (its layout width/height once `100%` has been resolved by RN's own layout engine — see jsxRuntimeCore.ts's own usage). */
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

  let kind: 'min' | 'max' | 'clamp';
  let inner: string | null;
  if ((inner = stripCall(spaced, 'min')) !== null) kind = 'min';
  else if ((inner = stripCall(spaced, 'max')) !== null) kind = 'max';
  else if ((inner = stripCall(spaced, 'clamp')) !== null) kind = 'clamp';
  else return null;

  const args = splitTopLevelCommas(inner);
  if (kind === 'clamp' && args.length !== 3) return null;
  if (kind !== 'clamp' && args.length < 1) return null;

  const operands = args.map((arg) => evaluateCalc(arg, LINEAR_OPS));
  if (operands.some((o) => o === null)) return null;
  const resolved = operands as LinearValue[];
  if (!resolved.some((o) => o.percent !== 0)) return null; // no percentage at all — defer to reduceConstantMath instead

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

/** The entry point for jsxRuntimeCore.ts: tries `calc()`, then `min()`, `max()` and `clamp()`. */
export function parsePercentRelativeExpr(token: string): PercentRelativeExpr | null {
  const calc = parsePercentRelativeCalc(token);
  if (calc) return { property: calc.property, resolve: (basisPx) => resolvePercentRelativeCalc(basisPx, calc) };
  return parsePercentRelativeMinMaxClamp(token);
}
