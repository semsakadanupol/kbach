// Finds class strings in source. A quote is matched by the same quote, so an apostrophe inside "…"
// doesn't end it; braces and parentheses are counted, so nested code doesn't end the scan.

import { readdirSync, readFileSync, statSync } from 'fs';
import { isAbsolute, join, relative, resolve } from 'path';
import { isLineComment, regexEnd, stringEnd } from './lexer';
import { expandGroups } from './wasmNode';

/**
 * Takes `//` and `/* *­/` comments out before scanning, leaving strings alone (a "//" in a URL
 * stays), so a class name in a comment isn't scanned. A comment inside a template's `${…}` stays,
 * which can only miss a comment, never add a class. Where strings and regexes end is lexer.ts's
 * business.
 */
function stripComments(code: string): string {
  let out = '';
  let i = 0;
  const n = code.length;

  while (i < n) {
    const two = code[i]! + (code[i + 1] ?? '');

    if (isLineComment(code, i)) {
      i += 2;
      while (i < n && code[i] !== '\n') i++;
      continue;
    }
    if (two === '/*') {
      i += 2;
      while (i < n && code[i] + (code[i + 1] ?? '') !== '*/') i++;
      i += 2;
      continue;
    }

    const ch = code[i]!;
    const end = ch === '/' ? regexEnd(code, i) : ch === '"' || ch === "'" ? stringEnd(code, i) + 1 : -1;
    if (end > 0) {
      out += pairedBackticks(code.slice(i, end));
      i = end;
      continue;
    }
    if (ch === '`') {
      out += ch;
      i++;
      let interpolationDepth = 0;
      while (i < n) {
        if (interpolationDepth === 0 && code[i] === '`') { out += code[i]; i++; break; }
        if (interpolationDepth === 0 && code[i] === '\\') { out += code[i]! + (code[i + 1] ?? ''); i += 2; continue; }
        if (interpolationDepth === 0 && code[i] + (code[i + 1] ?? '') === '${') {
          out += '${';
          i += 2;
          interpolationDepth = 1;
          continue;
        }
        if (interpolationDepth > 0) {
          if (code[i] === '{') interpolationDepth++;
          else if (code[i] === '}') {
            interpolationDepth--;
            if (interpolationDepth === 0) { out += '}'; i++; continue; }
          }
        }
        out += code[i];
        i++;
      }
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

/**
 * A string or regex with an odd backtick has them blanked: the template catch-all pairs backticks
 * from the top of the file, and a lone one turns every template after it inside out.
 */
function pairedBackticks(literal: string): string {
  return literal.split('`').length % 2 === 0 ? literal.replace(/`/g, ' ') : literal;
}

function splitClassTokens(str: string): string[] {
  return str.split(/\s+/).filter(Boolean);
}

// Never a class: leftover `${…}`, the half of a token before an interpolation (`nested-` from ``
// `nested-${size}` ``), or text without a letter or digit. A trailing `-` too; a leading one is a
// negative utility.
const NOT_A_CLASS_NAME_RE = /[${}]|-$|^[^\p{L}\p{N}]+$/u;

/** `(--gap)` / `(length:--size)` at the start of the text. */
const VAR_SHORTHAND_RE = /^\((?:[a-z-]+:)?--[A-Za-z0-9_-]+\)/;

/** The length of the CSS-variable shorthand at `i` (`p-(--gap)`, `bg-blue-6/(--o)`), or 0. */
function varShorthandLength(token: string, i: number): number {
  const before = token[i - 1];
  if (token[i] !== '(' || (before !== '-' && before !== '/')) return 0;
  return VAR_SHORTHAND_RE.exec(token.slice(i))?.[0].length ?? 0;
}

/**
 * Whether `token` has a parenthesis outside brackets. Real classes keep `calc()`, `rgb()`… inside
 * `[...]`, so such a token is prose the broad rules picked up (a heading reading `kb() —
 * runtime-assembled class strings`).
 */
function hasUnbracketedParen(token: string): boolean {
  let bracketDepth = 0;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if ((ch === '(' || ch === ')') && bracketDepth === 0) {
      // The CSS-variable shorthand is the one bare parenthesis Kbach has. Skipped whole.
      const shorthand = varShorthandLength(token, i);
      if (shorthand === 0) return true;
      i += shorthand - 1;
    }
  }
  return false;
}

function pushTokens(str: string, into: Set<string>): void {
  // variant groups (`hover:(a b)`) into plain classes first: each one is a candidate on its own,
  // checked and given CSS like any other (the engine's groups.rs)
  for (const tok of splitClassTokens(str.includes(':(') ? expandGroups(str) : str)) {
    if (tok && !NOT_A_CLASS_NAME_RE.test(tok) && !hasUnbracketedParen(tok)) into.add(tok);
  }
}

// How far to look on each side of a template literal for `>{` and `}<`.
const JSX_CHILD_CONTEXT_WINDOW = 40;
const JSX_CHILD_BEFORE_RE = />\s*\{\s*$/;
const JSX_CHILD_AFTER_RE = /^\s*\}\s*</;

/**
 * Whether the template literal from `matchStart` to `matchEnd` is a JSX child: `>{` right before
 * it, `}<` right after (`<h2>{`…`}</h2>`). That's text, so rule 4 skips it.
 */
function isJsxExpressionChildTemplateLiteral(code: string, matchStart: number, matchEnd: number): boolean {
  const before = code.slice(Math.max(0, matchStart - JSX_CHILD_CONTEXT_WINDOW), matchStart);
  const after = code.slice(matchEnd, matchEnd + JSX_CHILD_CONTEXT_WINDOW);
  return JSX_CHILD_BEFORE_RE.test(before) && JSX_CHILD_AFTER_RE.test(after);
}

function pushTemplateLiteralBody(body: string, into: Set<string>): void {
  const interpolationRe = /\$\{(?:[^{}]|\{[^{}]*\})*\}/g;
  let im: RegExpExecArray | null;
  while ((im = interpolationRe.exec(body)) !== null) {
    pushClassLikeStrings(im[0], into);
  }
  pushTokens(body.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, () => '$'), into);
}

// A string in a comparison is a value, not classes: in `clsx(lang === 'diff' && 'bg-green-6/10')`
// only the second one is.
const COMPARED_BEFORE_RE = /[=!]==?\s*$/;
const COMPARED_AFTER_RE = /^\s*[=!]==?/;

function pushClassLikeStrings(text: string, into: Set<string>): void {
  const quotedStringRe = /(["'`])((?:(?!\1).)*)\1/g;
  let qm: RegExpExecArray | null;
  while ((qm = quotedStringRe.exec(text)) !== null) {
    const [whole, quote, content] = qm;
    const before = text.slice(Math.max(0, qm.index - 4), qm.index);
    const after = text.slice(qm.index + whole.length, qm.index + whole.length + 4);
    if (COMPARED_BEFORE_RE.test(before) || COMPARED_AFTER_RE.test(after)) continue;
    if (quote === '`') pushTemplateLiteralBody(content!, into);
    else pushTokens(content!, into);
  }
}

// A lowercase JSX tag name (`<a`, `<img />`); components start with a capital. For the reset, which
// only needs the tags a project uses.
const JSX_TAG_RE = /<([a-z][a-zA-Z0-9]*)[\s/>]/g;

/** Exported for tests only — internal to the plugin otherwise. */
export function scanUsedTags(code: string): Set<string> {
  const cleaned = stripComments(code);
  const tags = new Set<string>();
  let m: RegExpExecArray | null;
  JSX_TAG_RE.lastIndex = 0;
  while ((m = JSX_TAG_RE.exec(cleaned)) !== null) tags.add(m[1]!);
  return tags;
}

/** Exported for tests only — internal to the plugin otherwise. */
export function extractClassStrings(rawCode: string): string[] {
  return extractClassCandidates(rawCode).tokens;
}

/**
 * Every class candidate in the file (`tokens`, which all get CSS), and those written where a class
 * is certain (`checked`): `className=`, `kb=` and composer-call arguments. Only those get an
 * "Unknown class" warning: rule 4 reads every other template literal too, where words (`Read about
 * ${title}`) aren't classes.
 */
export function extractClassCandidates(rawCode: string): { tokens: string[]; checked: Set<string> } {
  const code = stripComments(rawCode);
  const found = new Set<string>();

  // 1. String attributes: className="..." or kb="...". A value spanning lines that holds code isn't
  //    one: it's `className="` in a string, paired with a later quote.
  const simpleRe = /(?:className|kb)=(?:"([^"]{0,20000})"|'([^']{0,20000})')/g;
  let m: RegExpExecArray | null;
  while ((m = simpleRe.exec(code)) !== null) {
    const value = (m[1] ?? m[2])!;
    if (value.includes('\n') && /[;{}]|=\s*$/.test(value)) simpleRe.lastIndex = m.index + m[0].indexOf('=') + 2;
    else pushTokens(value, found);
  }

  // 2. className={...}, with nested braces counted. `\b` keeps `kb` and `cn` from matching inside
  //    longer names in minified files, and MAX_BLOCK_SCAN_LEN stops a block that never closes.
  const MAX_BLOCK_SCAN_LEN = 20_000;
  const jsxExprRe = /\b(?:className|kb)=\{/g;
  while ((m = jsxExprRe.exec(code)) !== null) {
    let depth = 1;
    let i = m.index + m[0].length;
    const scanEnd = Math.min(code.length, i + MAX_BLOCK_SCAN_LEN);
    let block = '';
    while (i < scanEnd && depth > 0) {
      const ch = code[i];
      if (ch === '{') depth++;
      else if (ch === '}') { if (--depth === 0) break; }
      block += ch;
      i++;
    }
    jsxExprRe.lastIndex = i + 1;
    if (depth === 0) pushClassLikeStrings(block, found);
  }

  // 3. clsx / cn / classnames / cx / kb() call — paren-depth tracking.
  const classComposerCallRe = /\b(?:clsx|cn|classnames|cx|kb)\(/g;
  while ((m = classComposerCallRe.exec(code)) !== null) {
    let depth = 1;
    let i = m.index + m[0].length;
    const scanEnd = Math.min(code.length, i + MAX_BLOCK_SCAN_LEN);
    let block = '';
    while (i < scanEnd && depth > 0) {
      const ch = code[i];
      if (ch === '(') depth++;
      else if (ch === ')') { if (--depth === 0) break; }
      block += ch;
      i++;
    }
    classComposerCallRe.lastIndex = i + 1;
    if (depth === 0) pushClassLikeStrings(block, found);
  }

  // 4. Any other template literal: one assigned to a variable and used as a className elsewhere.
  //    Except a JSX child (`>{`…`}<`), which is text.
  const checked = new Set(found);
  const templateRe = /`([^`]{1,2000})`/g;
  while ((m = templateRe.exec(code)) !== null) {
    if (isJsxExpressionChildTemplateLiteral(code, m.index, templateRe.lastIndex)) continue;
    pushTemplateLiteralBody(m[1]!, found);
  }

  return { tokens: [...found], checked };
}

const SKIP_DIRS = new Set(['node_modules', 'dist', 'build', 'out', '.next', '.output', '.git', '.svn', '.cache', 'coverage']);
const MAX_SCAN_DEPTH = 10;

const DEFAULT_FILE_MATCH = /\.(tsx?|jsx?)$/;

/**
 * Whether the first scan reads `file`: a source file under an include folder, not in a skipped or
 * dot folder. The dev server's watcher reports every file under the root, a build's output
 * included.
 */
export function isScannedSourceFile(root: string, includeDirs: readonly string[], file: string): boolean {
  if (!DEFAULT_FILE_MATCH.test(file)) return false;
  for (const dir of includeDirs) {
    const rel = relative(resolve(root, dir), file);
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) continue;
    const parts = rel.split(/[\\/]/);
    if (parts.length - 1 > MAX_SCAN_DEPTH + 1) continue;
    if (parts.every((part) => !part.startsWith('.') && !SKIP_DIRS.has(part))) return true;
  }
  return false;
}

/**
 * Walks `dir` and calls `onFile` for each file matching `fileMatch`: source files by default, or
 * the project's stylesheets (unknownClassWarnings.ts).
 */
export function scanDir(
  dir: string,
  onFile: (filePath: string, code: string) => void,
  depth = 0,
  fileMatch: RegExp = DEFAULT_FILE_MATCH,
): void {
  if (depth > MAX_SCAN_DEPTH) return;
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.startsWith('.') || SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    try {
      const st = statSync(full);
      if (st.isDirectory()) scanDir(full, onFile, depth + 1, fileMatch);
      else if (fileMatch.test(entry)) onFile(full, readFileSync(full, 'utf-8'));
    } catch {
      // Unreadable file/symlink — skip.
    }
  }
}
