/**
 * Named class bundles (2026-11-29): `kbach.config.js`'s `compose`, `{ btn: 'px-4 py-2 rounded-lg' }`.
 * A port of core-engine/src/compose.rs's native side for the Expo Go / iOS JS fallback, kept
 * identical by the cases both read (core-engine/tests/compose.json, compose.test.ts here).
 *
 * A compose token (`btn`, `md:btn`, `btn!`) stands for its classes, its variants and `!` applied to
 * each; a value can use variant groups and other names (at most `MAX_DEPTH` deep; a name that
 * refers back to itself is left as written). The classes of every compose token go FIRST, then the
 * element's own, so those win a tie the way they do on the web, where a compose rule sorts just
 * before a plain class of its tier.
 */
import { expandVariantGroups } from './groups';

const MAX_DEPTH = 8;

/** `token` split at its last `:` outside `[…]` and `(…)`: [variants with the colon, the rest]. */
function splitVariants(token: string): [string, string] {
  let depth = 0;
  let last = -1;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (ch === '[' || ch === '(') depth++;
    else if (ch === ']' || ch === ')') depth--;
    else if (ch === ':' && depth === 0) last = i;
  }
  return last < 0 ? ['', token] : [token.slice(0, last + 1), token.slice(last + 1)];
}

function stripImportant(base: string): [string, boolean] {
  if (base.endsWith('!')) return [base.slice(0, -1), true];
  if (base.startsWith('!')) return [base.slice(1), true];
  return [base, false];
}

function withImportant(cls: string, important: boolean): string {
  const [, base] = splitVariants(cls);
  return important && !cls.endsWith('!') && !base.startsWith('!') ? cls + '!' : cls;
}

function expandInto(prefix: string, value: string, important: boolean, compose: Record<string, string>, path: string[], out: string[]): void {
  for (const cls of expandVariantGroups(value).split(/\s+/).filter(Boolean)) {
    const [variants, base] = splitVariants(cls);
    const [name, bang] = stripImportant(base);
    const inner = Object.prototype.hasOwnProperty.call(compose, name) ? compose[name] : undefined;
    if (inner !== undefined && path.length < MAX_DEPTH && !path.includes(name)) {
      path.push(name);
      expandInto(prefix + variants, inner, important || bang, compose, path, out);
      path.pop();
    } else {
      out.push(withImportant(prefix + cls, important));
    }
  }
}

/** The classes a compose token stands for, or null when it isn't one. */
export function expandComposeToken(token: string, compose: Record<string, string> | undefined): string[] | null {
  if (!compose) return null;
  const [variants, base] = splitVariants(token);
  const [name, important] = stripImportant(base);
  if (!Object.prototype.hasOwnProperty.call(compose, name)) return null;
  const out: string[] = [];
  expandInto(variants, compose[name]!, important, compose, [name], out);
  return out;
}

/** `classString` (groups already expanded) with every compose token's classes first, then the rest. Unchanged without one. */
export function expandComposeClasses(classString: string, compose: Record<string, string> | undefined): string {
  if (!compose || Object.keys(compose).length === 0) return classString;
  const composed: string[] = [];
  const own: string[] = [];
  for (const token of classString.split(/\s+/).filter(Boolean)) {
    const classes = expandComposeToken(token, compose);
    if (classes) composed.push(...classes);
    else own.push(token);
  }
  return composed.length === 0 ? classString : [...composed, ...own].join(' ');
}
