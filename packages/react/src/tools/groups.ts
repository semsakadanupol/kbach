/**
 * Every class in a class string, with its variant groups applied, and where its own text is
 * (2026-11-28): for editors, which underline or explain a class at the spot it's written. In
 * `p-4 hover:(bg-blue-7 shadow-lg)`, `bg-blue-7` is the class `hover:bg-blue-7`, written at the
 * offsets of `bg-blue-7`. kbach-vscode's warnings and hovers use it, and the docs playground.
 *
 * The same rules as the engine's expander (core-engine/src/groups.rs), which turns a string into
 * the flat classes without offsets; tools/groups.test.ts holds this one to the cases the engine
 * and its Expo Go port share (core-engine/tests/variant-groups.json).
 */
export interface ClassAt {
  /** the class, its group's variants (and `!`) applied: `hover:bg-blue-7` */
  cls: string;
  /** where its own text starts and ends in the string (plus `base`) */
  start: number;
  end: number;
}

export function classesWithOffsets(str: string, base = 0): ClassAt[] {
  const out: ClassAt[] = [];
  for (const [from, to] of splitTopLevel(str, 0, str.length)) walk(str, from, to, '', false, base, out);
  return out;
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

function walk(s: string, from: number, to: number, prefix: string, important: boolean, base: number, out: ClassAt[]): void {
  const leaf = () => {
    // (a piece that only held together through an unclosed `(`, or a bare `:(`: split on spaces,
    // as the engine and the browser do, so each word is the class it really becomes)
    const re = /\S+/g;
    const text = s.slice(from, to);
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const word = m[0];
      const bare = word.split(':').pop() ?? word;
      const bang = important && !word.endsWith('!') && !bare.startsWith('!') ? '!' : '';
      out.push({ cls: prefix + word + bang, start: base + from + m.index, end: base + from + m.index + word.length });
    }
  };
  // a group's `(`: right after a variant's `:` (a variant before it), outside brackets
  let open = -1;
  let brackets = 0;
  for (let i = from; i < to; i++) {
    const ch = s[i];
    if (ch === '[') brackets++;
    else if (ch === ']') brackets--;
    else if (ch === '(' && brackets === 0 && i - from > 1 && s[i - 1] === ':') {
      open = i;
      break;
    }
  }
  if (open < 0) return leaf();
  let close = -1;
  let depth = 0;
  for (let i = open; i < to; i++) {
    const ch = s[i];
    if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') {
      depth--;
      if (depth === 0) {
        if (ch === ')') close = i;
        break;
      }
    }
  }
  if (close < 0) return leaf(); // unbalanced: as written, so it shows as an unknown class
  const rest = s.slice(close + 1, to);
  if (rest !== '' && rest !== '!') return leaf(); // something glued after it: not a group
  const inner = prefix + s.slice(from, open);
  for (const [a, b] of splitTopLevel(s, open + 1, close)) walk(s, a, b, inner, important || rest === '!', base, out);
}
