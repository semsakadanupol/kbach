/**
 * Named class sets from `kbach.config.js`'s `compose`, `{ btn: 'px-4 py-2 rounded-lg' }`. A copy of
 * core-engine/src/compose.rs for the JS engine; both run the cases in
 * core-engine/tests/compose.json.
 *
 * A name (`btn`, `md:btn`, `btn!`) stands for its classes, with its variants and `!` applied to
 * each. A value can use groups and other names (at most `MAX_DEPTH` deep; a name that refers back
 * to itself stays as written). The names' classes go first and the element's own after, so the
 * element's own win a tie, as on the web; `OWN_CLASSES` marks where those start.
 */
import { expandVariantGroups } from './groups';

const MAX_DEPTH = 8;

/** Not a class: the element's own classes start here. They win over a name's even when those are narrower. */
export const OWN_CLASSES = '_kbown';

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

/** The classes a compose name stands for, or undefined when `name` isn't one. */
function composed(name: string, compose: Record<string, string>): string | undefined {
  return Object.prototype.hasOwnProperty.call(compose, name) ? compose[name] : undefined;
}

interface Around {
  prefix: string;
  important: boolean;
  /** the names being expanded, so that one naming itself stops */
  path: string[];
}

/** `value`'s classes, with the compose names in it expanded too. */
function expand(value: string, compose: Record<string, string>, { prefix, important, path }: Around): string[] {
  const classes = expandVariantGroups(value).split(/\s+/).filter(Boolean);
  return classes.flatMap((cls) => {
    const [variants, base] = splitVariants(cls);
    const [name, bang] = stripImportant(base);
    const inner = composed(name, compose);
    if (inner === undefined || path.length >= MAX_DEPTH || path.includes(name)) {
      return [withImportant(prefix + cls, important)];
    }
    return expand(inner, compose, { prefix: prefix + variants, important: important || bang, path: [...path, name] });
  });
}

/** The classes a compose token stands for, or null when it isn't one. */
export function expandComposeToken(token: string, compose: Record<string, string> | undefined): string[] | null {
  if (!compose) return null;
  const [variants, base] = splitVariants(token);
  const [name, important] = stripImportant(base);
  const value = composed(name, compose);
  return value === undefined ? null : expand(value, compose, { prefix: variants, important, path: [name] });
}

/**
 * `classString` (groups already expanded) with every compose token's classes first, then the rest.
 * Unchanged without one.
 */
export function expandComposeClasses(classString: string, compose: Record<string, string> | undefined): string {
  if (!compose || Object.keys(compose).length === 0) return classString;
  const composed: string[] = [];
  const own: string[] = [];
  for (const token of classString.split(/\s+/).filter(Boolean)) {
    const classes = expandComposeToken(token, compose);
    if (classes) composed.push(...classes);
    else own.push(token);
  }
  if (composed.length === 0) return classString;
  return [...composed, ...(own.length ? [OWN_CLASSES, ...own] : [])].join(' ');
}
