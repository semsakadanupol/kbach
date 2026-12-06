/**
 * Finds every candidate class token in a document, WITH its absolute
 * character offset, for diagnostics to anchor a range to — the one thing
 * `@kbach/react`'s own build-time scanner (`vite-plugin/scan.ts`) never
 * needed, since it only ever checked SET membership, not position.
 *
 * Deliberately narrower than that scanner: only `className="..."` /
 * `kb="..."` literal-string attributes, and `clsx(/cn(/kb(/classnames(/cx(`
 * call arguments' QUOTED string literals — no backtick-template-literal
 * catch-all. That catch-all is exactly what caused real false-positive
 * "Unknown class" warnings on plain prose earlier in this project's own
 * history (see packages/react/src/vite-plugin/scan.ts's own doc comments
 * on `isJsxExpressionChildTemplateLiteral`/`hasUnbracketedParen`) — a
 * missed dynamic class there just means the BUILD doesn't statically see
 * it (safe default: still resolves fine via runtime `kb()`), but a false
 * positive HERE is a live, in-your-face squiggly underline on text that
 * was never a class at all. Erring conservative is the right trade in an
 * editor diagnostic, the opposite of the build-time scanner's own
 * reasoning.
 */

import { classesWithOffsets } from '@kbach/react/tools';

export interface TokenMatch {
  /** the class, its variant group's variants applied (`hover:bg-blue-7` in `hover:(bg-blue-7)`) */
  token: string;
  /** where its own text is: `bg-blue-7`'s, inside a group */
  start: number;
  end: number;
  /** the group's variants in front of the written text (`hover:`), '' outside a group: an edit to
   * the text (a quick fix, the color picker) writes the class without them */
  prefix: string;
}

/** Every class in `str`, variant groups applied (2026-11-28; `@kbach/react/tools`'s classesWithOffsets). */
export function splitTokensWithOffsets(str: string, baseOffset: number): TokenMatch[] {
  return classesWithOffsets(str, baseOffset).map(({ cls, start, end }) => {
    const written = str.slice(start - baseOffset, end - baseOffset);
    const bang = cls.endsWith('!') && !written.endsWith('!') ? 1 : 0;
    return { token: cls, start, end, prefix: cls.slice(0, cls.length - written.length - bang) };
  });
}

/** A whole class (as `TokenMatch.token`) as its text is written in place: without its group's variants or added `!`. */
export function writtenForm(cls: string, match: Pick<TokenMatch, 'prefix'>): string {
  const bare = match.prefix && cls.startsWith(match.prefix) ? cls.slice(match.prefix.length) : cls;
  return match.prefix && bare.endsWith('!') ? bare.slice(0, -1) : bare;
}

const SIMPLE_ATTR_RE = /(?:className|kb)=(["'])((?:(?!\1).)*)\1/g;
const CALL_RE = /\b(?:clsx|cn|classnames|cx|kb)\(/g;
const QUOTED_STRING_RE = /(["'])((?:(?!\1).)*)\1/g;

const MAX_BLOCK_SCAN_LEN = 20_000;

/**
 * `code` with every `//` and `/* *\/` comment replaced by spaces (newlines
 * kept), so offsets still line up with the document. A `clsx('…')` example
 * written in a comment used to be checked like real code. Strings are
 * skipped over, so a "//" inside one (a URL) isn't taken for a comment.
 */
function blankComments(code: string): { code: string; strings: [number, number][] } {
  const out = code.split('');
  const strings: [number, number][] = [];
  const n = code.length;
  let i = 0;
  const blank = (from: number, to: number) => {
    for (let k = from; k < to && k < n; k++) if (out[k] !== '\n' && out[k] !== '\r') out[k] = ' ';
  };
  while (i < n) {
    const ch = code[i]!;
    const next = code[i + 1];
    if (ch === '/' && next === '/') {
      const end = code.indexOf('\n', i);
      blank(i, end === -1 ? n : end);
      i = end === -1 ? n : end;
    } else if (ch === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      blank(i, stop);
      i = stop;
    } else if (ch === '"' || ch === "'" || ch === '`') {
      const start = i;
      i++;
      // '…' and "…" end at the line's end: an apostrophe in JSX text
      // (<p>Don't</p>) isn't a string, and mustn't swallow the code after it.
      while (i < n && code[i] !== ch && (ch === '`' || code[i] !== '\n')) i += code[i] === '\\' ? 2 : 1;
      if (i < n && code[i] === ch) {
        i++;
        strings.push([start, i]);
      } else {
        i = start + 1; // unterminated on its line: not a string
      }
    } else {
      i++;
    }
  }
  return { code: out.join(''), strings };
}

/** Whether `offset` falls inside one of the (sorted) string ranges. */
function insideString(strings: [number, number][], offset: number): boolean {
  let lo = 0;
  let hi = strings.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const [s, e] = strings[mid]!;
    if (offset < s) hi = mid - 1;
    else if (offset >= e) lo = mid + 1;
    else return true;
  }
  return false;
}

// A string on either side of a comparison is a value being tested, not a
// class: in `clsx(lang === 'diff' && 'bg-green-6/10')` only the second
// string is classes (same rule as @kbach/react's build-time scanner).
const COMPARED_BEFORE_RE = /[=!]==?\s*$/;
const COMPARED_AFTER_RE = /^\s*[=!]==?/;

/** One class string in the document: an attribute's value or a quoted argument of `clsx(`/`cn(`/…. */
export interface ClassString {
  /** offset of its first character (after the opening quote) */
  start: number;
  text: string;
}

/** How a document is read: JS/TS(X) (`className=`, `clsx(`…), or an HTML page (`class=`, its inline scripts). */
export type DocumentKind = 'js' | 'html';

/** The kind of a VS Code language id: `html` is an HTML page, everything else this extension handles is JS. */
export function documentKind(languageId: string): DocumentKind {
  return languageId === 'html' ? 'html' : 'js';
}

/** Every class in the document, each with where it's written. */
export function scanClassTokens(rawCode: string, kind: DocumentKind = 'js'): TokenMatch[] {
  return scanClassStrings(rawCode, kind).flatMap((s) => splitTokensWithOffsets(s.text, s.start));
}

/** The class strings themselves (2026-11-29: for the per-string conflict check and the group/ungroup actions). */
export function scanClassStrings(rawCode: string, kind: DocumentKind = 'js'): ClassString[] {
  return kind === 'html' ? scanHtmlClassStrings(rawCode) : scanJsClassStrings(rawCode);
}

// `el.classList.add('a', 'b')` / `remove` / `replace('a', 'b')`: every quoted argument is a class;
// `toggle('a', on)`: the first. Read in an HTML page's inline scripts, where @kbach/browser styles
// every class the page ends up with (not in JS/TS files: a React app's classList is usually a
// plain CSS hook, and a false underline there is worse than a missed one).
const CLASS_LIST_RE = /\bclassList\s*\.\s*(add|remove|toggle|replace)\s*\(/g;

function scanJsClassStrings(rawCode: string, options: { classList?: boolean } = {}): ClassString[] {
  const { code, strings } = blankComments(rawCode);
  const found: ClassString[] = [];

  let m: RegExpExecArray | null;
  SIMPLE_ATTR_RE.lastIndex = 0;
  while ((m = SIMPLE_ATTR_RE.exec(code)) !== null) {
    // `'<div className="x" />'` written inside a JS string (a test fixture,
    // a code sample) is text, not JSX.
    if (insideString(strings, m.index)) continue;
    // The opening quote is the first occurrence of the captured quote
    // character in the whole match (`className="` or `kb='`) — content
    // starts exactly one character after it.
    const contentStart = m.index + m[0].indexOf(m[1]!) + 1;
    found.push({ start: contentStart, text: m[2]! });
  }

  CALL_RE.lastIndex = 0;
  while ((m = CALL_RE.exec(code)) !== null) {
    // A real call is never inside quotes: `cn(` in a string (a test
    // fixture, a message) used to start a "call" that ran into the code
    // after it, flagging every word there.
    if (insideString(strings, m.index)) continue;
    let depth = 1;
    let i = m.index + m[0].length;
    const scanEnd = Math.min(code.length, i + MAX_BLOCK_SCAN_LEN);
    const blockStart = i;
    while (i < scanEnd && depth > 0) {
      const ch = code[i];
      if (ch === '(') depth++;
      else if (ch === ')') {
        if (--depth === 0) break;
      }
      i++;
    }
    if (depth === 0) {
      const block = code.slice(blockStart, i);
      QUOTED_STRING_RE.lastIndex = 0;
      let qm: RegExpExecArray | null;
      while ((qm = QUOTED_STRING_RE.exec(block)) !== null) {
        const before = block.slice(Math.max(0, qm.index - 4), qm.index);
        const after = block.slice(qm.index + qm[0].length, qm.index + qm[0].length + 4);
        if (COMPARED_BEFORE_RE.test(before) || COMPARED_AFTER_RE.test(after)) continue;
        const contentStart = blockStart + qm.index + 1;
        found.push({ start: contentStart, text: qm[2]! });
      }
    }
    CALL_RE.lastIndex = i + 1;
  }

  if (options.classList) {
    CLASS_LIST_RE.lastIndex = 0;
    while ((m = CLASS_LIST_RE.exec(code)) !== null) {
      if (insideString(strings, m.index)) continue;
      const blockStart = m.index + m[0].length;
      const close = code.indexOf(')', blockStart);
      if (close === -1) continue;
      const block = code.slice(blockStart, close);
      QUOTED_STRING_RE.lastIndex = 0;
      let qm: RegExpExecArray | null;
      while ((qm = QUOTED_STRING_RE.exec(block)) !== null) {
        found.push({ start: blockStart + qm.index + 1, text: qm[2]! });
        if (m[1] === 'toggle') break; // toggle's second argument is the on/off condition
      }
    }
  }

  return found.sort((a, b) => a.start - b.start);
}

// --- HTML pages (2026-12-06: before, an .html file got no completion, hover or checks at all) ----

/** One attribute of a tag: its lowercased name and, with `=`, its value (`open`: a quote not closed yet). */
interface HtmlAttribute {
  name: string;
  value: { start: number; text: string; quoted: boolean; open: boolean } | null;
}

/**
 * The tag starting at `lt` (a `<` followed by a letter), read the way a browser tokenizes it: its
 * attributes, quoted values may span lines and hold a `>` (`[&>p]:mt-2`). `end` is just past its
 * `>`, or the text's end for a tag still being typed (`open`). Null when `lt` doesn't start a tag
 * (`a < b` in text).
 */
export function readHtmlTag(text: string, lt: number): { name: string; attributes: HtmlAttribute[]; end: number; open: boolean } | null {
  const m = /^<([a-zA-Z][\w:.-]*)/.exec(text.slice(lt, lt + 80));
  if (!m) return null;
  const name = m[1]!.toLowerCase();
  const attributes: HtmlAttribute[] = [];
  const n = text.length;
  const space = (c: string | undefined) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f';
  let i = lt + m[0].length;
  for (;;) {
    while (i < n && space(text[i])) i++;
    if (i >= n) return { name, attributes, end: n, open: true };
    const ch = text[i]!;
    if (ch === '>') return { name, attributes, end: i + 1, open: false };
    if (ch === '<') return { name, attributes, end: i, open: false }; // a tag left unclosed: the next one starts here
    if (ch === '/' || ch === '"' || ch === "'" || ch === '=') {
      i++;
      continue;
    }
    const nameStart = i;
    while (i < n && !space(text[i]) && !'=>/<"\''.includes(text[i]!)) i++;
    const attrName = text.slice(nameStart, i).toLowerCase();
    let j = i;
    while (j < n && space(text[j])) j++;
    if (text[j] !== '=') {
      attributes.push({ name: attrName, value: null });
      continue;
    }
    j++;
    while (j < n && space(text[j])) j++;
    const quote = text[j];
    if (quote === '"' || quote === "'") {
      const close = text.indexOf(quote, j + 1);
      if (close === -1) {
        attributes.push({ name: attrName, value: { start: j + 1, text: text.slice(j + 1), quoted: true, open: true } });
        return { name, attributes, end: n, open: true };
      }
      attributes.push({ name: attrName, value: { start: j + 1, text: text.slice(j + 1, close), quoted: true, open: false } });
      i = close + 1;
    } else {
      const valueStart = j;
      while (j < n && !space(text[j]) && text[j] !== '>') j++;
      attributes.push({ name: attrName, value: { start: valueStart, text: text.slice(valueStart, j), quoted: false, open: false } });
      i = j;
    }
  }
}

/** A `<script>` whose content is JavaScript (no `type`, or a JS one): not JSON, an import map or a template. */
function isJsScript(attributes: HtmlAttribute[]): boolean {
  const type = attributes.find((a) => a.name === 'type')?.value?.text.trim().toLowerCase();
  return !type || /^(?:text\/javascript|application\/javascript|module|text\/babel|text\/jsx)$/.test(type);
}

// A value written with a template language's syntax ({{ }}, {% %}, ${ }, <% %>, <? ?>): an .html file
// can be a Jinja/Django/Angular/Handlebars template, and those pieces aren't classes.
const TEMPLATE_SYNTAX_RE = /\{\{|\{%|\$\{|<%|<\?/;

/**
 * Every `class` attribute's value in an HTML page, and the class strings of its inline scripts
 * (`clsx(`…, `classList.add(`…). Comments are skipped, and so are `<style>`, `<textarea>` and
 * `<title>` content (text, not tags); `:class` / `[class.x]` (Vue, Alpine, Angular bindings) are
 * other attributes, not `class`.
 */
function scanHtmlClassStrings(html: string): ClassString[] {
  const found: ClassString[] = [];
  const lower = html.toLowerCase();
  const n = html.length;
  let i = 0;
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) break;
    if (html.startsWith('<!--', lt)) {
      const close = html.indexOf('-->', lt + 4);
      i = close === -1 ? n : close + 3;
      continue;
    }
    const tag = readHtmlTag(html, lt);
    if (!tag) {
      i = lt + 1;
      continue;
    }
    for (const a of tag.attributes) {
      if (a.name !== 'class' || !a.value || a.value.open || TEMPLATE_SYNTAX_RE.test(a.value.text)) continue;
      if (!a.value.quoted && a.value.text.includes('{')) continue;
      found.push({ start: a.value.start, text: a.value.text });
    }
    i = tag.end;
    if (tag.name === 'script' || tag.name === 'style' || tag.name === 'textarea' || tag.name === 'title') {
      const close = lower.indexOf('</' + tag.name, i);
      const end = close === -1 ? n : close;
      if (tag.name === 'script' && isJsScript(tag.attributes)) {
        for (const s of scanJsClassStrings(html.slice(i, end), { classList: true })) found.push({ start: s.start + i, text: s.text });
      }
      i = end;
    }
  }
  return found;
}

/**
 * Splits a single class token on ':' outside `[...]` brackets — modifier
 * segments first, the base utility last (`dark:bg-[url(a:b)]` ->
 * `['dark', 'bg-[url(a:b)]']`). Parentheses count too, as in the engine's
 * own parser: the `:` of `text-(length:--size)` is a type hint, not a
 * modifier separator. The ONE copy every TypeScript caller in
 * this package uses (`colorToken.ts`, `nativeUnsupported.ts`), so the
 * color decorator and the native-unsupported diagnostic can never split
 * the same token two different ways. `scripts/generate-vocabulary.mjs`
 * keeps its own plain-JS copy only because it runs as a standalone Node
 * script, before any TypeScript build — keep it in sync with this one.
 */
export function splitRespectingBrackets(token: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of token) {
    if (ch === '[' || ch === '(') depth++;
    else if (ch === ']' || ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ':' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts;
}
