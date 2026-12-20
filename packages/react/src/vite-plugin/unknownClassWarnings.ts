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

function findLineCol(code: string, needle: string): { line: number; column: number } | null {
  let index = code.indexOf(needle);
  while (index !== -1) {
    const before = index === 0 ? ' ' : code[index - 1]!;
    const after = index + needle.length >= code.length ? ' ' : code[index + needle.length]!;
    if (CLASS_EDGE.test(before) && CLASS_EDGE.test(after)) break;
    index = code.indexOf(needle, index + 1);
  }
  if (index === -1) index = code.indexOf(needle);
  if (index === -1) return null;
  let line = 1;
  let lastNewline = -1;
  for (let i = 0; i < index; i++) {
    if (code.charCodeAt(i) === 10 /* \n */) {
      line++;
      lastNewline = i;
    }
  }
  return { line, column: index - lastNewline };
}

/** Exported for tests only — internal to the plugin otherwise. */
export function scanCssFileInto(code: string, into: Set<string>): void {
  const re = new RegExp(CSS_CLASS_SELECTOR_RE.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) into.add(m[1]!);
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

// `group` and `peer` are markers that `group-*` and `peer-*` variants look for, with no CSS of
// their own, so they'd look like typos.
const MARKER_CLASSES = new Set(['group', 'peer']);

/** `group`/`peer` exactly, or `group/sidebar`/`peer/field` — real Tailwind's named-group/peer syntax (see registry.rs's `split_named_group_suffix` for the modifier half of this feature). Mirrors `resolve_style.rs`'s own `is_marker_utility` exactly. */
function isMarkerClass(base: string): boolean {
  if (MARKER_CLASSES.has(base)) return true;
  const slashIdx = base.lastIndexOf('/');
  if (slashIdx === -1) return false;
  return MARKER_CLASSES.has(base.slice(0, slashIdx)) && slashIdx < base.length - 1;
}

/**
 * Warns once per class that the engine doesn't know and no project stylesheet has. `isResolvable`
 * is the caller's to decide. `code` is the file's source, only used to find the class's
 * `line:column`; without it, the path alone is printed.
 */
/** A Tailwind CSS shade at the end of a color class: bg-blue-500, text-gray-50/40. */
const TAILWIND_SHADE = /-(?:50|[1-9]00|950)(?:\/|$)/;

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
  // Only computed for a class that really is unknown (the engine tries
  // every one-character edit, so it isn't free).
  const suggestion = suggest?.(token) ?? null;
  const hint = suggestion
    ? `${gray('— did you mean')} ${highlight(suggestion)}${gray('?')}${TAILWIND_SHADE.test(token) ? gray(' Kbach color shades run 1–12, not 50–950.') : ''}`
    : gray('— no Kbach utility or project CSS rule matches it. Typo?');
  console.warn(`${kbachTag()} ${gray('Unknown class')} ${highlight(token)} ${hint}\n  ${bold('at')} ${location}`);
}
