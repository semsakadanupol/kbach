/**
 * Groups kbach.css as a person would write it. The engine resolves each class on its own, so a
 * compose name came out as one `.btn-primary { … }` per class, and every hover rule in its own
 * `@media (hover: hover)`. Two passes over rules already in cascade order:
 *
 * 1. Neighbouring rules with the same wrappers and selector become one rule, declarations in order:
 *    `.btn-primary { a } .btn-primary { b }` -> `.btn-primary { a; b }`.
 * 2. Neighbouring rules in the same at-rule share one wrapper.
 *
 * Only neighbours, so the cascade stays the same. Declarations are kept as written, repeats too (a
 * repeat can be a fallback for older browsers). Anything else (`@keyframes`, a wrapper with more
 * than one rule) passes through and ends a run.
 */

interface Parsed {
  /** the at-rule preludes around the rule, outermost first (`@media (hover: hover)`) */
  wrappers: string[];
  selector: string;
  declarations: string;
}

const RULE_RE = /^([^{}@][^{}]*?)\s*\{\s*([^{}]*?)\s*\}$/;
const WRAPPER_RE = /^(@(?:media|supports|container|starting-style|layer)\b[^{}]*?)\s*\{\s*([\s\S]*)\s*\}$/;

export function parseRule(rule: string): Parsed | null {
  const wrappers: string[] = [];
  let inner = rule.trim();
  for (let m = WRAPPER_RE.exec(inner); m; m = WRAPPER_RE.exec(inner)) {
    wrappers.push(m[1]!.trim());
    inner = m[2]!.trim();
  }
  const r = RULE_RE.exec(inner);
  if (!r) return null;
  return { wrappers, selector: r[1]!.trim(), declarations: r[2]!.trim().replace(/;\s*$/, '') };
}

const wrap = (wrappers: string[], body: string): string => wrappers.reduceRight((inner, w) => `${w} { ${inner} }`, body);
const sameWrappers = (a: string[], b: string[]) => a.length === b.length && a.every((w, i) => w === b[i]);

export function mergeAdjacentRules(rules: string[]): string[] {
  // pass 1: same wrappers + same selector, side by side -> one rule
  const merged: (Parsed | string)[] = [];
  for (const rule of rules) {
    const p = parseRule(rule);
    const last = merged[merged.length - 1];
    if (p && last && typeof last !== 'string' && last.selector === p.selector && sameWrappers(last.wrappers, p.wrappers)) {
      last.declarations = last.declarations && p.declarations ? `${last.declarations}; ${p.declarations}` : last.declarations || p.declarations;
    } else {
      merged.push(p ?? rule);
    }
  }

  // pass 2: side by side inside the same wrappers -> one wrapper
  const out: string[] = [];
  let run: Parsed[] = [];
  const flush = () => {
    if (run.length === 0) return;
    const body = run.map((p) => `${p.selector} { ${p.declarations} }`).join(' ');
    out.push(wrap(run[0]!.wrappers, body));
    run = [];
  };
  for (const item of merged) {
    if (typeof item === 'string') {
      flush();
      out.push(item);
      continue;
    }
    if (item.wrappers.length === 0) {
      flush();
      out.push(`${item.selector} { ${item.declarations} }`);
      continue;
    }
    if (run.length > 0 && !sameWrappers(run[0]!.wrappers, item.wrappers)) flush();
    run.push(item);
  }
  flush();
  return out;
}
