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
import { splitTopLevelCommas, stripCall } from './jsEngine/calc';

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

const NEG = (v: LinearValue): LinearValue => ({ percent: -v.percent, px: -v.px });
const ADD = (a: LinearValue, b: LinearValue): LinearValue => ({ percent: a.percent + b.percent, px: a.px + b.px });
const SUB = (a: LinearValue, b: LinearValue): LinearValue => ({ percent: a.percent - b.percent, px: a.px - b.px });

/** `a * b` — valid only when at least one side is a pure constant (its own `percent` is 0); returns `null` for "percent times percent", which isn't a real linear value. */
function MUL(a: LinearValue, b: LinearValue): LinearValue | null {
  if (a.percent === 0) return { percent: b.percent * a.px, px: b.px * a.px };
  if (b.percent === 0) return { percent: a.percent * b.px, px: a.px * b.px };
  return null;
}

/** `a / b` — valid only when the divisor is a pure constant (dividing by "some fraction of an unknown size" has no linear result); `null` on division by zero too. */
function DIV(a: LinearValue, b: LinearValue): LinearValue | null {
  if (b.percent !== 0 || b.px === 0) return null;
  return { percent: a.percent / b.px, px: a.px / b.px };
}

/**
 * Evaluates one calc expression over `LinearValue`s, with the same grammar as `jsEngine/calc.ts`:
 *   expr   := term (('+' | '-') term)*
 *   term   := factor (('*' | '/') factor)*
 *   factor := NUMBER[UNIT] | '(' expr ')'
 * `NUMBER[UNIT]` also takes a `%` here.
 */
class PercentAwareEvaluator {
  private readonly s: string;
  private pos = 0;

  constructor(s: string) {
    this.s = s;
  }

  parseExprToEnd(): LinearValue | null {
    const value = this.expr();
    if (value === null) return null;
    this.skipWs();
    return this.pos === this.s.length ? value : null;
  }

  private skipWs(): void {
    while (this.pos < this.s.length && /\s/.test(this.s[this.pos]!)) this.pos++;
  }

  private peek(): string | undefined {
    this.skipWs();
    return this.s[this.pos];
  }

  private expr(): LinearValue | null {
    let value = this.term();
    if (value === null) return null;
    for (;;) {
      const ch = this.peek();
      if (ch === '+') {
        this.pos++;
        const rhs = this.term();
        if (rhs === null) return null;
        value = ADD(value, rhs);
      } else if (ch === '-') {
        this.pos++;
        const rhs = this.term();
        if (rhs === null) return null;
        value = SUB(value, rhs);
      } else {
        return value;
      }
    }
  }

  private term(): LinearValue | null {
    let value = this.factor();
    if (value === null) return null;
    for (;;) {
      const ch = this.peek();
      if (ch === '*') {
        this.pos++;
        const rhs = this.factor();
        if (rhs === null) return null;
        const result = MUL(value, rhs);
        if (result === null) return null;
        value = result;
      } else if (ch === '/') {
        this.pos++;
        const rhs = this.factor();
        if (rhs === null) return null;
        const result = DIV(value, rhs);
        if (result === null) return null;
        value = result;
      } else {
        return value;
      }
    }
  }

  private factor(): LinearValue | null {
    const ch = this.peek();
    if (ch === undefined) return null;
    if (ch === '(') {
      this.pos++;
      const value = this.expr();
      if (value === null || this.peek() !== ')') return null;
      this.pos++;
      return value;
    }
    if (ch === '-') {
      this.pos++;
      const value = this.factor();
      return value === null ? null : NEG(value);
    }
    return this.numberWithUnit();
  }

  private numberWithUnit(): LinearValue | null {
    this.skipWs();
    const start = this.pos;
    while (this.pos < this.s.length && (/[0-9]/.test(this.s[this.pos]!) || this.s[this.pos] === '.')) this.pos++;
    if (this.pos === start) return null;
    const n = Number(this.s.slice(start, this.pos));
    if (!Number.isFinite(n)) return null;

    if (this.s[this.pos] === '%') {
      this.pos++;
      return { percent: n, px: 0 };
    }

    // Only px and rem are constants; any other unit (vw, vh, ch …) fails the whole expression.
    const unitStart = this.pos;
    while (this.pos < this.s.length && /[a-zA-Z]/.test(this.s[this.pos]!)) this.pos++;
    const unit = this.s.slice(unitStart, this.pos);
    switch (unit) {
      case '':
        return { percent: 0, px: n };
      case 'px':
        return { percent: 0, px: n };
      case 'rem':
        return { percent: 0, px: n * 16 };
      default:
        return null;
    }
  }
}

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

  const result = new PercentAwareEvaluator(inner).parseExprToEnd();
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
 * `PercentAwareEvaluator`, so it can be a full expression (`min(50%-1rem,20rem)`). If any argument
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

  const operands = args.map((arg) => new PercentAwareEvaluator(arg.trim()).parseExprToEnd());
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
