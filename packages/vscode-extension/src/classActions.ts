/**
 * Text edits inside one class string, for the editor's refactors (2026-11-29):
 * - group: `hover:bg-blue-7 p-4 hover:shadow-lg` -> `hover:(bg-blue-7 shadow-lg) p-4`;
 * - ungroup: `hover:(bg-blue-7 dark:(text-white))` -> `hover:bg-blue-7 hover:dark:(text-white)`,
 *   one level at a time, so it's the exact reverse of a group;
 * - remove one class (the conflict quick fix), and a group it leaves empty.
 *
 * Pure: offsets are into the class string's own text, and the caller adds where it starts.
 * Variant groups' syntax is root AGENTS.md §8.2 (core-engine/src/groups.rs).
 */

export interface TextEdit {
  start: number;
  end: number;
  newText: string;
}

interface Piece {
  start: number;
  end: number;
  text: string;
}

/** Whitespace-separated pieces of `s` outside every `(…)` and `[…]` (a whole group is one piece). */
export function topLevelPieces(s: string): Piece[] {
  const pieces: Piece[] = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (/\s/.test(ch) && depth === 0) {
      if (start >= 0) pieces.push({ start, end: i, text: s.slice(start, i) });
      start = -1;
    } else if (start < 0 && !/\s/.test(ch)) {
      start = i;
    }
  }
  if (start >= 0) pieces.push({ start, end: s.length, text: s.slice(start) });
  return pieces;
}

/** `piece` as a variant group: its variants (`hover:dark:`), inside text, and trailing `!`; null if it isn't one. */
export function asGroup(piece: string): { prefix: string; inner: string; important: boolean } | null {
  let brackets = 0;
  for (let i = 0; i < piece.length; i++) {
    const ch = piece[i];
    if (ch === '[') brackets++;
    else if (ch === ']') brackets--;
    else if (ch === '(' && brackets === 0 && i > 1 && piece[i - 1] === ':') {
      let depth = 0;
      for (let j = i; j < piece.length; j++) {
        const c = piece[j];
        if (c === '(' || c === '[') depth++;
        else if (c === ')' || c === ']') {
          depth--;
          if (depth === 0) {
            const rest = piece.slice(j + 1);
            if (c !== ')' || (rest !== '' && rest !== '!')) return null;
            return { prefix: piece.slice(0, i), inner: piece.slice(i + 1, j), important: rest === '!' };
          }
        }
      }
      return null;
    }
  }
  return null;
}

/** The first variant of a piece (`hover` in `hover:dark:p-4` or `hover:(…)`), with what follows it; null without one. */
function firstVariant(piece: string): { variant: string; rest: string } | null {
  let depth = 0;
  for (let i = 0; i < piece.length; i++) {
    const ch = piece[i];
    if (ch === '[' || ch === '(') depth++;
    else if (ch === ']' || ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ':' && depth === 0) {
      const variant = piece.slice(0, i);
      const rest = piece.slice(i + 1);
      return variant && rest ? { variant, rest } : null;
    }
  }
  return null;
}

const pieceAt = (pieces: Piece[], offset: number) => pieces.find((p) => offset >= p.start && offset <= p.end);

/**
 * Every piece of `text` with the same first variant as the one at `offset`, as one group in the
 * first one's place: flat classes lose the variant, groups of it give up their inside. Null when
 * there's no variant there, or nothing to group it with. An important group (`hover:(…)!`) is
 * never merged: its `!` would spread to the rest.
 */
export function groupVariantAt(text: string, offset: number): { variant: string; count: number; edit: TextEdit } | null {
  const pieces = topLevelPieces(text);
  const here = pieceAt(pieces, offset);
  const target = here && firstVariant(here.text);
  if (!target) return null;
  const insides = (p: Piece): string[] | null => {
    const fv = firstVariant(p.text);
    if (!fv || fv.variant !== target.variant) return null;
    if (fv.rest.startsWith('(')) {
      const g = asGroup(p.text);
      if (!g || g.important || g.prefix !== `${target.variant}:`) return null;
      return topLevelPieces(g.inner).map((x) => x.text);
    }
    return [fv.rest];
  };
  const members = pieces.filter((p) => insides(p) !== null);
  if (members.length < 2) return null;
  const first = members[0]!;
  const last = members[members.length - 1]!;
  const group = `${target.variant}:(${members.flatMap((p) => insides(p)!).join(' ')})`;
  let out = '';
  let cursor = first.start;
  for (const p of pieces) {
    if (p.start < first.start || p.end > last.end) continue;
    if (p === first) {
      out += group;
    } else if (members.includes(p)) {
      // dropped, with the whitespace before it
    } else {
      out += text.slice(cursor, p.start) + p.text;
    }
    cursor = p.end;
  }
  return { variant: target.variant, count: members.length, edit: { start: first.start, end: last.end, newText: out } };
}

/** The group at `offset` written out one level: `hover:(a dark:(b))!` -> `hover:a! hover:dark:(b)!`. */
export function ungroupAt(text: string, offset: number): { prefix: string; edit: TextEdit } | null {
  const here = pieceAt(topLevelPieces(text), offset);
  const g = here && asGroup(here.text);
  if (!here || !g) return null;
  const classes = topLevelPieces(g.inner).map(({ text: inner }) => g.prefix + inner + (g.important && !inner.endsWith('!') ? '!' : ''));
  return { prefix: g.prefix, edit: { start: here.start, end: here.end, newText: classes.join(' ') } };
}

/**
 * Removes the class written at [start, end) and the whitespace on one side of it; if that empties
 * the group it was in (`hover:(p-4)` -> `hover:()`), the whole group goes.
 */
export function removeClassAt(text: string, start: number, end: number): TextEdit {
  let from = start;
  let to = end;
  while (to < text.length && /[ \t]/.test(text[to]!)) to++;
  if (to === end || to === text.length) {
    // nothing (or only the end) after it: take the space before it instead
    to = end;
    while (from > 0 && /[ \t]/.test(text[from - 1]!)) from--;
  }
  // the innermost group around it, if that's now empty: `…:(` and `)` with only spaces between
  const after = text.slice(0, from) + text.slice(to);
  let l = from - 1;
  while (l >= 0 && /\s/.test(after[l]!)) l--;
  let r = from;
  while (r < after.length && /\s/.test(after[r]!)) r++;
  if (after[l] === '(' && after[r] === ')' && after[l - 1] === ':') {
    let groupStart = l - 1;
    let brackets = 0;
    while (groupStart > 0) {
      const ch = after[groupStart - 1]!;
      if (ch === ']') brackets++;
      else if (ch === '[') brackets--;
      else if (brackets === 0 && (/\s/.test(ch) || ch === '(')) break;
      groupStart--;
    }
    const groupEnd = r + 1 + (after[r + 1] === '!' ? 1 : 0);
    // measured back in the original text: everything from `to` on moved left by (to - from)
    return removeClassAt(text, groupStart, groupEnd + (to - from));
  }
  return { start: from, end: to, newText: '' };
}

/** `text` with `edit` applied (tests, and checking an edit before offering it). */
export function applyEdit(text: string, edit: TextEdit): string {
  return text.slice(0, edit.start) + edit.newText + text.slice(edit.end);
}
