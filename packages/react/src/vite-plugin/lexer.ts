/**
 * Where the strings, comments and regex literals of a JS/TSX file end, for the two passes that
 * walk source text without a real parser: scan.ts's `stripComments` and groups.ts's
 * `rewriteVariantGroups`. Both used to take any quote for the start of a string that runs to the
 * next one like it, lines away or not. A quote in a regex (`/["'`]/`) or an apostrophe in JSX text
 * (`Don't`) turned strings and code inside out from there on: comments were read as code (a JSDoc's
 * `className="…"` warned as `Unknown class …`, 2026-12-18) and real classes were taken for comments.
 */

/** A word after which a `/` starts a regex, not a division. */
const REGEX_AFTER_WORD = /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw|new|do|else|yield|await|instanceof|default)$/;

/** Index of the last character before `i` that isn't a space or a line break, or -1. */
function lastCodeIndex(code: string, i: number): number {
  let p = i - 1;
  while (p >= 0 && /\s/.test(code[p]!)) p--;
  return p;
}

/**
 * The index just after the regex literal that starts at `i` (a `/`), flags not included, or -1
 * when that `/` isn't one: a division, or JSX's `</p>` and `<br />`. Decided by what comes before
 * it, and only for one closed on its own line. After `)` or `}` it's taken for a division, the
 * far more common case.
 */
export function regexEnd(code: string, i: number): number {
  const p = lastCodeIndex(code, i);
  if (p >= 0) {
    const prev = code[p]!;
    const starts = prev === '>' ? code[p - 1] === '=' : /[=(,[:;!&|?{+\-*%~^]/.test(prev) || REGEX_AFTER_WORD.test(code.slice(Math.max(0, p - 11), p + 1));
    if (!starts) return -1;
  }
  let inSet = false;
  for (let j = i + 1; j < code.length && code[j] !== '\n'; j++) {
    const ch = code[j];
    if (ch === '\\') j++;
    else if (ch === '[') inSet = true;
    else if (ch === ']') inSet = false;
    else if (ch === '/' && !inSet) return j + 1;
  }
  return -1;
}

/**
 * The index of the quote that closes the string starting at `i` (a `'` or `"`), or -1 when that
 * quote opens no string: an apostrophe in JSX text. Only a JSX attribute's value (after a `=`) may
 * run over several lines.
 */
export function stringEnd(code: string, i: number): number {
  const quote = code[i];
  let attribute: boolean | null = null;
  for (let j = i + 1; j < code.length; j++) {
    const ch = code[j];
    if (ch === quote) return j;
    if (ch === '\\') j += code[j + 1] === '\r' ? 2 : 1;
    else if (ch === '\n') {
      attribute ??= code[lastCodeIndex(code, i)] === '=';
      if (!attribute) return -1;
    }
  }
  return -1;
}

/** Whether a `//` at `i` starts a comment: not in an address (`https://…`) written in JSX text. */
export function isLineComment(code: string, i: number): boolean {
  return code[i] === '/' && code[i + 1] === '/' && !(code[i - 1] === ':' && /[a-z]/i.test(code[i - 2] ?? ''));
}
