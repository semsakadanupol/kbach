/**
 * A copy of `packages/core-engine/src/calc.rs`: reduces a `calc()`, `clamp()`, `min()` or `max()`
 * made only of px, rem and plain numbers to one px number. Percentages can't be reduced on native.
 * Keep it in step with calc.rs by hand.
 */

/** `raw` is the arbitrary value's content with its enclosing `[...]` already stripped, e.g. `calc(16px+8px)`. */
export function reduceConstantMath(raw: string): number | null {
  const trimmed = raw.trim();
  const calc = stripCall(trimmed, 'calc');
  if (calc !== null) {
    return evaluateCalc(calc, PX_OPS);
  }
  const clamp = stripCall(trimmed, 'clamp');
  if (clamp !== null) {
    const args = splitTopLevelCommas(clamp);
    if (args.length !== 3) return null;
    const [min, preferred, max] = args.map((a) => evaluateCalc(a, PX_OPS));
    if (min === null || preferred === null || max === null) return null;
    // Real CSS clamp(MIN, PREFERRED, MAX) semantics: max(MIN, min(PREFERRED, MAX)).
    return Math.max(min, Math.min(preferred, max));
  }
  const min = stripCall(trimmed, 'min');
  if (min !== null) {
    const values = splitTopLevelCommas(min).map((a) => evaluateCalc(a, PX_OPS));
    return values.some((v) => v === null) ? null : Math.min(...(values as number[]));
  }
  const max = stripCall(trimmed, 'max');
  if (max !== null) {
    const values = splitTopLevelCommas(max).map((a) => evaluateCalc(a, PX_OPS));
    return values.some((v) => v === null) ? null : Math.max(...(values as number[]));
  }
  return null;
}

/** Exported for `layoutCalc.ts`'s percentage-relative parsing, which needs this exact same "isolate a function call's inner text, honoring nested parens" extraction — a naive `[^)]+`-style regex breaks the moment a nested `(...)` appears before the real closing paren (`calc((100%/2)-10px)`). */
export function stripCall(raw: string, name: string): string | null {
  if (!raw.startsWith(name)) return null;
  const afterName = raw.slice(name.length).trimStart();
  if (!afterName.startsWith('(') || !afterName.endsWith(')')) return null;
  return afterName.slice(1, -1);
}

/** Splits on top-level commas only — a comma inside a nested `(...)` doesn't count as an argument separator. Exported for `layoutCalc.ts`'s percentage-relative `min()`/`max()`/`clamp()` support, which needs the exact same argument-splitting this file already does. */
export function splitTopLevelCommas(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) {
      parts.push(s.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(s.slice(start).trim());
  return parts;
}

/**
 * What a `calc()` value is made of. This file reduces to plain px numbers; layoutCalc.ts keeps
 * "percent + px" pairs. Null from any of these fails the whole expression.
 */
export interface CalcOps<T> {
  /** `unit` is as written: '', 'px', 'rem', '%' … */
  number(n: number, unit: string): T | null;
  add(a: T, b: T): T;
  subtract(a: T, b: T): T;
  multiply(a: T, b: T): T | null;
  divide(a: T, b: T): T | null;
}

const PX_OPS: CalcOps<number> = {
  number: constantPx,
  add: (a, b) => a + b,
  subtract: (a, b) => a - b,
  multiply: (a, b) => a * b,
  divide: (a, b) => (b === 0 ? null : a / b),
};

/** Px for the units that are constant on native, null for any other (`%`, `vw`, `ch` …). */
export function constantPx(n: number, unit: string): number | null {
  if (unit === '' || unit === 'px') return n;
  return unit === 'rem' ? n * 16 : null;
}

/**
 * Evaluates one `calc()` expression, with the same grammar as calc.rs:
 *   expr   := term (('+' | '-') term)*
 *   term   := factor (('*' | '/') factor)*
 *   factor := '-' factor | NUMBER[UNIT] | '(' expr ')'
 * Null if any part of it can't be used: reducing only some of it would give a wrong number.
 */
export function evaluateCalc<T>(s: string, ops: CalcOps<T>): T | null {
  let pos = 0;

  const peek = (): string | undefined => {
    while (/\s/.test(s[pos] ?? '')) pos++;
    return s[pos];
  };

  const expr = (): T | null => {
    let value = term();
    while (value !== null && (peek() === '+' || peek() === '-')) {
      const op = s[pos++] === '+' ? ops.add : ops.subtract;
      const rhs = term();
      value = rhs === null ? null : op(value, rhs);
    }
    return value;
  };

  const term = (): T | null => {
    let value = factor();
    while (value !== null && (peek() === '*' || peek() === '/')) {
      const op = s[pos++] === '*' ? ops.multiply : ops.divide;
      const rhs = factor();
      value = rhs === null ? null : op(value, rhs);
    }
    return value;
  };

  const factor = (): T | null => {
    const ch = peek();
    if (ch === '(') {
      pos++;
      const value = expr();
      if (peek() !== ')') return null;
      pos++;
      return value;
    }
    if (ch === '-') {
      pos++;
      const value = factor();
      const zero = ops.number(0, '');
      return value === null || zero === null ? null : ops.subtract(zero, value);
    }
    const m = /^([0-9.]+)(%|[a-zA-Z]*)/.exec(s.slice(pos));
    if (!m || !Number.isFinite(Number(m[1]))) return null;
    pos += m[0].length;
    return ops.number(Number(m[1]), m[2]!);
  };

  const value = expr();
  return peek() === undefined ? value : null;
}
