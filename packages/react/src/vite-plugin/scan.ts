// Ported from old-kbach/src/vite-plugin.ts's extractClassStrings and its
// helpers — proven, already-bug-fixed string extraction (same-quote
// backreferences so an apostrophe inside a double-quoted attribute doesn't
// truncate it; brace/paren-depth tracking so a nested object/call doesn't
// stop the scan at the first `}`/`)`). Narrowed to this project's actual
// surface: no styled() scanning (this project has no styled() HOC).

import { readdirSync, readFileSync, statSync } from 'fs';
import { isAbsolute, join, relative, resolve } from 'path';
import { isLineComment, regexEnd, stringEnd } from './lexer';
import { expandGroups } from './wasmNode';

/**
 * Strips `//` and `/* *­/` comments out of `code` before any extraction rule
 * below runs, WITHOUT touching string/template content (a "//" inside a URL
 * string must survive). Without this, a JSDoc example like
 * `` // try `flex items-center` for centering `` gets tokenized as two real
 * classes by the unconditional template-literal rule further down — this
 * pre-pass fixes that for every rule at once, not just that one, since a
 * commented-out `className="..."` attribute has the identical problem.
 *
 * Deliberately not a full JS/TS tokenizer: a template literal's `${...}`
 * interpolation is tracked only via brace depth (consistent with
 * `pushTemplateLiteralBody`'s own one-level nesting elsewhere in this
 * file), so a comment genuinely nested inside an interpolation's own
 * expression isn't stripped — a rare case, and failing to strip it there
 * only risks under-stripping, never the false-positive class extraction
 * this function exists to prevent.
 *
 * Where a string or a regex literal ends is lexer.ts's business.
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
 * A string or regex with its backticks blanked when there's an odd one out (`/["'`]/`): the
 * catch-all for template literals pairs backticks from the top of the file, so a lone one made it
 * read the code between the templates after it instead of the templates.
 */
function pairedBackticks(literal: string): string {
  return literal.split('`').length % 2 === 0 ? literal.replace(/`/g, ' ') : literal;
}

function splitClassTokens(str: string): string[] {
  return str.split(/\s+/).filter(Boolean);
}

// Never a real class name, regardless of how it was extracted: leftover
// ${...} interpolation syntax the extraction couldn't fully resolve, the
// static remainder of a token whose other half was an interpolation
// ("nested-" from `` `nested-${size}` ``), or ternary/quote punctuation left
// over from a mismatched/partially-resolved expression. Negative-value
// utilities (`-mt-4`) legitimately start with "-", so only a TRAILING dash
// is filtered. Nor is anything without a letter or a digit: the "…" of
// `className="…"` in an example.
const NOT_A_CLASS_NAME_RE = /[${}]|-$|^[^\p{L}\p{N}]+$/u;

/**
 * True if `token` contains a `(`/`)` that isn't nested inside a `[...]`
 * bracket pair WITHIN THAT SAME TOKEN — never valid Kbach syntax. Every
 * real use of `calc()`/`rgb()`/`var()`/etc. is always wrapped in an
 * arbitrary-value bracket (`w-[calc(50%-1rem)]`, `bg-[rgb(255,0,0)]`);
 * a bare, unbracketed paren never appears in a real utility. Reported
 * live: the scanner's own necessarily-broad rules (any `kb(...)`/`clsx(...)`
 * call-shaped text anywhere in the file, any backtick template literal —
 * see their own doc comments for why the trade-off is deliberate: missing
 * a real dynamic class silently is worse than an extra false-positive
 * candidate) occasionally sweep up plain prose that happens to contain a
 * literal `kb()` — e.g. documentation text like `kb() — runtime-assembled
 * class strings` inside a JSX heading, nowhere near an actual call. Since
 * that candidate then fails to resolve as any real utility, it produced a
 * spurious "Unknown class ... Typo?" warning with nothing to fix. This
 * check can't catch every such case (a bare English word with no
 * punctuation, like "runtime" alone, is syntactically indistinguishable
 * from a real single-word utility — see this repo's own AGENTS.md for
 * that known, narrower limitation), but it's a safe, zero-false-negative
 * filter for the parenthesized shape specifically.
 */
function hasUnbracketedParen(token: string): boolean {
  let bracketDepth = 0;
  for (let i = 0; i < token.length; i++) {
    const ch = token[i];
    if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if ((ch === '(' || ch === ')') && bracketDepth === 0) {
      // The one unbracketed parenthesis that IS Kbach syntax: Tailwind v4's
      // CSS-variable shorthand, `p-(--gap)`, `text-(length:--size)`,
      // `bg-blue-6/(--o)`, `supports-(--x):flex` — a variable name, with an
      // optional type hint, right after a `-` or `/`. Skipped whole; the
      // prose shapes this function exists for (`kb()`, `clsx(...)`) never
      // look like that. Before, every class written this way was dropped
      // here and never reached the engine in a static build.
      const shorthand = ch === '(' && i > 0 && (token[i - 1] === '-' || token[i - 1] === '/') ? VAR_SHORTHAND_RE.exec(token.slice(i)) : null;
      if (shorthand === null) return true;
      i += shorthand[0].length - 1;
    }
  }
  return false;
}

/** `(--gap)` / `(length:--size)` at the start of the text. */
const VAR_SHORTHAND_RE = /^\((?:[a-z-]+:)?--[A-Za-z0-9_-]+\)/;

function pushTokens(str: string, into: Set<string>): void {
  // variant groups (`hover:(a b)`) into plain classes first: each one is a candidate on its own,
  // checked and given CSS like any other (the engine's groups.rs)
  for (const tok of splitClassTokens(str.includes(':(') ? expandGroups(str) : str)) {
    if (tok && !NOT_A_CLASS_NAME_RE.test(tok) && !hasUnbracketedParen(tok)) into.add(tok);
  }
}

// How far to look on each side of a template literal for the `>{`/`}<`
// JSX-expression-child shape — generous enough for realistic whitespace/
// newline formatting between the tag and the `{`, but still bounded so a
// pathological file can't make this scan expensive.
const JSX_CHILD_CONTEXT_WINDOW = 40;
const JSX_CHILD_BEFORE_RE = />\s*\{\s*$/;
const JSX_CHILD_AFTER_RE = /^\s*\}\s*</;

/**
 * True if the template literal spanning `matchStart`..`matchEnd` in `code`
 * (backtick-to-backtick, inclusive) is a JSX expression child — `>{` right
 * before it, `}<` right after — the shape `<h2>{\`...\`}</h2>` produces.
 * See rule 4's own doc comment in `extractClassStrings` for why that shape
 * specifically is excluded from the catch-all template-literal scan.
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

// A string on either side of a comparison is a value being tested, not a
// class: in `clsx(lang === 'diff' && 'bg-green-6/10')` only the second
// string is classes. Without this, 'diff' was warned about as an unknown
// class (and `tone === 'code' ? 'a' : 'b'` warned about "code").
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

// Matches a JSX opening/self-closing tag's name, e.g. the `a` in `<a href=`
// or `<a>`, the `img` in `<img />` — lowercase-only, since intrinsic HTML
// elements in JSX must start lowercase (a capitalized `<Section>` is a
// component reference, never a real DOM tag, and is naturally excluded by
// this pattern rather than needing a separate filter). Used to drive
// reset.ts's buildResetCSS() — only the tags a project actually renders
// need their reset rules in the static kbach.css.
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
 * Every class candidate in the file (`tokens`, all of which get CSS), and the ones written where a
 * class is certain (`checked`): `className=`/`kb=` and the `clsx(`/`cn(`/`kb(`… arguments. Only
 * those are worth an "Unknown class" warning. Rule 4's catch-all reads every other template literal
 * too, so a sentence (`Read about ${title}`) or a CSS value (`-${h}px 0px`) there gets candidates
 * that are just words; generating nothing for them is harmless, warning about them was noise
 * (2026-12-17, reported from a real React Router app: "Read", "about", "0px", "co-worker." …).
 */
export function extractClassCandidates(rawCode: string): { tokens: string[]; checked: Set<string> } {
  const code = stripComments(rawCode);
  const found = new Set<string>();

  // 1. Simple string attrs: className="..." or kb="...".
  // A value may run over several lines. One that does and holds code isn't a
  // value: the text `className="` in a string, paired with a later quote.
  const simpleRe = /(?:className|kb)=(?:"([^"]{0,20000})"|'([^']{0,20000})')/g;
  let m: RegExpExecArray | null;
  while ((m = simpleRe.exec(code)) !== null) {
    const value = (m[1] ?? m[2])!;
    if (value.includes('\n') && /[;{}]|=\s*$/.test(value)) simpleRe.lastIndex = m.index + m[0].indexOf('=') + 2;
    else pushTokens(value, found);
  }

  // 2. JSX expression block: className={...} — brace-tracking for nested {}.
  // `\b` anchors both patterns below to a whole identifier — without it,
  // "kb"/"cn" match as bare substrings of any longer minified identifier
  // (e.g. "...arkb={" or "reactCn("), and a stray huge minified/vendor file
  // under an `include` dir could otherwise produce thousands of spurious
  // matches. MAX_BLOCK_SCAN_LEN caps the manual depth-scan walk per match so
  // a malformed/never-closing match can't walk to EOF of a large file —
  // bounds each match's cost regardless of file size or match count.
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

  // 4. Any other template literal in the file — catches one assigned to a
  // variable and spread into className some other way. Harmless to double-
  // scan one already caught above — `found` is a Set. Skips one shaped
  // like a JSX expression child (`>{` ... `}<` — the only place a
  // template literal can appear as JSX display text; a literal backtick
  // character in real JSX text is just a character, never template-
  // literal syntax) — that's plain prose, never a class source, and rules
  // 1–3 already cover every className=/kb=/composer-call shape that
  // actually assigns a template literal to styling. Reported live: a
  // heading like `<h2>{\`kb() — runtime-assembled class strings\`}</h2>`
  // had every word split out as its own false-positive class candidate
  // ("runtime-assembled", "strings", …) with nothing to fix.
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
 * Whether `file` is one the initial scan (`scanDir` over each of `includeDirs`) reads: a source
 * file under one of them, not in a skipped or dot folder. The dev server's watcher reports every
 * file under the project root, and its handlers used to scan any changed .js/.ts outside
 * node_modules: a production build written while it ran (`build/client/assets/three-….js`) was
 * scanned, and three.js's minified `"[\\[\\]\\.:\\/]"` became two broken rules in kbach.css
 * (2026-12-17). Now the watcher reads exactly what a fresh start does.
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
 * Recursively walks `dir`, calling `onFile` for every entry matching
 * `fileMatch` (source files by default). Shared by scanning source files
 * for class strings (the default) and — via a different `fileMatch` —
 * scanning the project's own stylesheets for literal class selectors (see
 * unknownClassWarnings.ts) — the walking logic (skip dirs, depth cap,
 * unreadable-file handling) is identical either way.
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
