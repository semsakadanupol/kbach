/**
 * Where a JS/TSX file's strings, comments and regex literals end, for the two passes that read
 * source text without a parser (scan.ts's `stripComments`, groups.ts's `rewriteVariantGroups`). A
 * quote in a regex (`/["'`]/`) or an apostrophe in JSX text (`Don't`) mustn't start a string.
 */

/** A word after which a `/` starts a regex, not a division. */
const REGEX_AFTER_WORD =
  /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw|new|do|else|yield|await|instanceof|default)$/;
/** A character after which a `/` starts a regex. */
const REGEX_AFTER_CHAR = /[=(,[:;!&|?{+\-*%~^]/;

/** Index of the last character before `i` that isn't a space or a line break, or -1. */
function lastCodeIndex(code: string, i: number): number {
  let p = i - 1;
  while (p >= 0 && /\s/.test(code[p]!)) p--;
  return p;
}

/** Whether a `/` after the code character at `p` starts a regex. */
function canStartRegex(code: string, p: number): boolean {
  if (p < 0) return true;
  if (code[p] === '>') return code[p - 1] === '='; // `=>`, not the end of a tag
  return REGEX_AFTER_CHAR.test(code[p]!) || REGEX_AFTER_WORD.test(code.slice(Math.max(0, p - 11), p + 1));
}

/**
 * The index just after the regex literal starting at `i` (a `/`), without its flags, or -1 when
 * it's not one: a division, or `</p>`, `<br />`. Decided by what comes before it, and only for a
 * regex closed on its own line. After `)` or `}` it's a division, the common case.
 */
export function regexEnd(code: string, i: number): number {
  if (!canStartRegex(code, lastCodeIndex(code, i))) return -1;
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
 * The index of the quote closing the string at `i`, or -1 when that quote opens no string (an
 * apostrophe in JSX text). Only a JSX attribute value may span lines.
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
