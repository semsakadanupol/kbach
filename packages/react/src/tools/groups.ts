/**
 * Every class in a class string, with its variant groups applied, and where its own text is, for
 * editors that underline or explain a class where it's written. In `p-4 hover:(bg-blue-7
 * shadow-lg)`, `bg-blue-7` is the class `hover:bg-blue-7`, at the offsets of `bg-blue-7`.
 *
 * The same rules as the engine's expander (groups.rs); tools/groups.test.ts checks it against the
 * shared cases in core-engine/tests/variant-groups.json.
 */
export interface ClassAt {
  /** the class, its group's variants (and `!`) applied: `hover:bg-blue-7` */
  cls: string;
  /** where its own text starts and ends in the string (plus `base`) */
  start: number;
  end: number;
}

export function classesWithOffsets(str: string, base = 0): ClassAt[] {
  const found = splitTopLevel(str, 0, str.length).flatMap(([from, to]) =>
    classesIn(str, from, to, { prefix: '', important: false }),
  );
  return found.map(({ cls, start, end }) => ({ cls, start: start + base, end: end + base }));
}

/** Whitespace-separated pieces of `s[from..to)` outside every `(…)` and `[…]`. */
function splitTopLevel(s: string, from: number, to: number): [number, number][] {
  const parts: [number, number][] = [];
  let depth = 0;
  let start = -1;
  for (let i = from; i < to; i++) {
    const ch = s[i]!;
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    const space = /\s/.test(ch);
    if (space && depth <= 0) {
      if (start >= 0) parts.push([start, i]);
      start = -1;
      depth = Math.max(depth, 0);
    } else if (start < 0 && !space) {
      start = i;
    }
  }
  if (start >= 0) parts.push([start, to]);
  return parts;
}

/** Where a group's `(` is: right after a variant's `:`, outside brackets. -1 without one. */
function groupOpen(s: string, from: number, to: number): number {
  let brackets = 0;
  for (let i = from; i < to; i++) {
    if (s[i] === '[') brackets++;
    else if (s[i] === ']') brackets--;
    else if (s[i] === '(' && brackets === 0 && i - from > 1 && s[i - 1] === ':') return i;
  }
  return -1;
}

/** The `)` that closes the `(` at `open`, or -1 when the brackets don't balance. */
function groupClose(s: string, open: number, to: number): number {
  let depth = 0;
  for (let i = open; i < to; i++) {
    const ch = s[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (depth === 0) return ch === ')' ? i : -1;
  }
  return -1;
}

/** What the groups around a class give it. */
interface Around {
  prefix: string;
  important: boolean;
}

/**
 * The words of a piece that isn't a group. Usually one; several when only an unclosed `(` or a bare
 * `:(` held it together. Then each is the class it really becomes, as in the engine and the browser.
 */
function plainClasses(piece: string, start: number, { prefix, important }: Around): ClassAt[] {
  return [...piece.matchAll(/\S+/g)].map((match) => {
    const word = match[0];
    const base = word.split(':').pop() ?? word;
    const alreadyImportant = word.endsWith('!') || base.startsWith('!');
    const at = start + match.index;
    return { cls: prefix + word + (important && !alreadyImportant ? '!' : ''), start: at, end: at + word.length };
  });
}

/** The classes in `s[from..to)`, one piece of a class string: a plain class, or a group. */
function classesIn(s: string, from: number, to: number, around: Around): ClassAt[] {
  const plain = () => plainClasses(s.slice(from, to), from, around);

  const open = groupOpen(s, from, to);
  if (open < 0) return plain();
  const close = groupClose(s, open, to);
  if (close < 0) return plain(); // unbalanced: as written, so it shows as an unknown class
  const rest = s.slice(close + 1, to);
  if (rest !== '' && rest !== '!') return plain(); // something glued after it: not a group

  const inside = { prefix: around.prefix + s.slice(from, open), important: around.important || rest === '!' };
  return splitTopLevel(s, open + 1, close).flatMap(([a, b]) => classesIn(s, a, b, inside));
}
