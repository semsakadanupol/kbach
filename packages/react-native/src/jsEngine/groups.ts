/**
 * Variant groups (2026-11-28): `hover:(bg-blue-7 shadow-lg)` → `hover:bg-blue-7 hover:shadow-lg`.
 * A port of core-engine/src/groups.rs for the Expo Go / iOS JS fallback: same rules, kept
 * identical by the cases both read (core-engine/tests/variant-groups.json, groups.test.ts here).
 *
 * A group is a `(` right after a variant's `:`, outside any `[…]`, closed by its matching `)`;
 * groups nest (`md:(p-8 hover:(bg-sky-7))`) and a `!` after one makes each of its classes
 * important. Anything else is left exactly as written: `p-(--x)`, `bg-[url(a.png)]`,
 * `[&:hover]:`, and an unbalanced group (so it shows up as an unknown class).
 */
export function expandVariantGroups(input: string): string {
  if (!input.includes(':(')) return input;
  const out: string[] = [];
  for (const token of splitTopLevel(input)) expandToken(token, '', false, out);
  return out.join(' ');
}

/** Splits on whitespace that sits outside every `(…)` and `[…]`. */
function splitTopLevel(s: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    const space = /\s/.test(ch);
    if (space && depth <= 0) {
      if (start >= 0) {
        parts.push(s.slice(start, i));
        start = -1;
      }
      depth = Math.max(depth, 0);
    } else if (start < 0 && !space) {
      start = i;
    }
  }
  if (start >= 0) parts.push(s.slice(start));
  return parts;
}

/** The index of a group's `(`: right after a `:`, outside brackets. */
function groupOpen(token: string): number {
  let brackets = 0;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (ch === '[') brackets++;
    else if (ch === ']') brackets--;
    // (a variant before the colon: a bare `:(`, a sad face in prose, is no group)
    else if (ch === '(' && brackets === 0 && i > 1 && token[i - 1] === ':') return i;
  }
  return -1;
}

/** The index of the `)` that closes the `(` at `open`. */
function groupClose(token: string, open: number): number {
  let depth = 0;
  for (let i = open; i < token.length; i++) {
    const ch = token[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') {
      depth--;
      if (depth === 0) return ch === ')' ? i : -1;
    }
  }
  return -1;
}

function pushClass(prefix: string, cls: string, important: boolean, out: string[]): void {
  if (!cls) return;
  const bare = cls.split(':').pop() ?? cls;
  // `!` once, at the end (Tailwind v4's form), unless the class already has it either way
  out.push(prefix + cls + (important && !cls.endsWith('!') && !bare.startsWith('!') ? '!' : ''));
}

function expandToken(token: string, prefix: string, important: boolean, out: string[]): void {
  const open = groupOpen(token);
  if (open < 0) return pushClass(prefix, token, important, out);
  const close = groupClose(token, open);
  // unbalanced: as written, so it surfaces as an unknown class
  if (close < 0) return pushClass(prefix, token, important, out);
  const rest = token.slice(close + 1);
  // something glued after the group (`hover:(a)b`): not a group, as written
  if (rest !== '' && rest !== '!') return pushClass(prefix, token, important, out);
  const innerPrefix = prefix + token.slice(0, open);
  for (const part of splitTopLevel(token.slice(open + 1, close))) expandToken(part, innerPrefix, rest === '!' || important, out);
}
