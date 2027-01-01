// An unknown class isn't always a typo: it may come from the project's own CSS, CSS Modules or a
// library. Warn only when the engine doesn't know it and no project stylesheet (.css, .scss, .sass,
// .less) has it, found by a simple scan of their text.
import { join } from 'path';
import { scanDir } from './scan';
import { blue, bold, gray, green, highlight, kbachTag } from '../terminalWarn';

const CSS_CLASS_SELECTOR_RE = /\.(-?[a-zA-Z_][a-zA-Z0-9_-]*)/g;
const CSS_FILE_RE = /\.(css|scss|sass|less)$/;

// A token's edges: a space, quote, backtick, brace, parenthesis or line edge, so `p-4` isn't found
// inside `p-48`. The location is printed as `path:line:column`, which terminals turn into a link.
const CLASS_EDGE = /[\s"'`{}()]/;

/** Where `token` stands on its own in `code`, or else where its text first appears. -1: nowhere. */
function findToken(code: string, token: string): number {
  for (let at = code.indexOf(token); at !== -1; at = code.indexOf(token, at + 1)) {
    const before = code[at - 1] ?? ' ';
    const after = code[at + token.length] ?? ' ';
    if (CLASS_EDGE.test(before) && CLASS_EDGE.test(after)) return at;
  }
  return code.indexOf(token);
}

function findLineCol(code: string, token: string): { line: number; column: number } | null {
  const index = findToken(code, token);
  if (index === -1) return null;
  const linesBefore = code.slice(0, index).split('\n');
  return { line: linesBefore.length, column: linesBefore[linesBefore.length - 1]!.length + 1 };
}

/** Adds every class selector in a stylesheet to `into`. Exported for tests. */
export function scanCssFileInto(code: string, into: Set<string>): void {
  for (const match of code.matchAll(CSS_CLASS_SELECTOR_RE)) into.add(match[1]!);
}

/** Scans every stylesheet under `includeDirs` for literal class selectors. */
export function scanProjectCssSelectors(root: string, includeDirs: string[]): Set<string> {
  const projectCssClasses = new Set<string>();
  for (const dir of includeDirs) {
    scanDir(join(root, dir), (_filePath, code) => scanCssFileInto(code, projectCssClasses), 0, CSS_FILE_RE);
  }
  return projectCssClasses;
}

// Strips the variants (hover:, dark:…), leaving the class name a stylesheet would have.
function stripModifierPrefix(token: string): string {
  return token.replace(/^(?:[a-zA-Z0-9_/-]+:)+/, '');
}

// `group` and `peer` are markers that `group-*` and `peer-*` variants look for, and `not-prose`
// one that `prose` stays out of, with no CSS of their own, so they'd look like typos.
const MARKER_CLASSES = new Set(['group', 'peer', 'not-prose']);

/** `group`, `peer`, or a named one (`group/sidebar`). The same rule as resolve_style.rs's `is_marker_utility`. */
function isMarkerClass(base: string): boolean {
  if (MARKER_CLASSES.has(base)) return true;
  const slash = base.lastIndexOf('/');
  if (slash === -1) return false;
  const hasName = slash < base.length - 1;
  return hasName && MARKER_CLASSES.has(base.slice(0, slash));
}

/** A Tailwind CSS shade at the end of a color class: bg-blue-500, text-gray-50/40. */
const TAILWIND_SHADE = /-(?:50|[1-9]00|950)(?:\/|$)/;

/** What the warning says after the class: the class that was probably meant, or that nothing matches. */
function hintFor(token: string, suggestion: string | null): string {
  if (!suggestion) return gray('— no Kbach utility or project CSS rule matches it. Typo?');
  const shades = TAILWIND_SHADE.test(token) ? gray(' Kbach color shades run 1–12, not 50–950.') : '';
  return `${gray('— did you mean')} ${highlight(suggestion)}${gray('?')}${shades}`;
}

/**
 * Warns once per class that the engine doesn't know and no project stylesheet has. `isResolvable`
 * is the caller's to decide. `code` is the file's source, only used to find the class's
 * `line:column`; without it, the path alone is printed.
 */
export function warnIfUnknownClass(
  token: string,
  filePath: string,
  code: string,
  isResolvable: boolean,
  projectCssClasses: Set<string>,
  warnedTokens: Set<string>,
  suggest?: (token: string) => string | null,
): void {
  if (isResolvable || warnedTokens.has(token)) return;

  const base = stripModifierPrefix(token);
  if (!base || projectCssClasses.has(base) || isMarkerClass(base)) return;

  warnedTokens.add(token);
  const pos = findLineCol(code, token);
  // The path in blue, the line and column in green, as most tools print a location.
  const location = pos ? `${blue(filePath)}${green(`:${pos.line}:${pos.column}`)}` : blue(filePath);
  // Asked only for a class that really is unknown: the engine tries every one-character edit.
  const hint = hintFor(token, suggest?.(token) ?? null);
  console.warn(`${kbachTag()} ${gray('Unknown class')} ${highlight(token)} ${hint}\n  ${bold('at')} ${location}`);
}
