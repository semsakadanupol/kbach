/**
 * Variant groups in source (2026-11-28): `className="p-4 hover:(bg-blue-7 shadow-lg)"` becomes
 * `className="p-4 hover:bg-blue-7 hover:shadow-lg"` as the Vite plugin builds (its `transform`
 * hook) and as the Next.js loader loads a file (`@kbach/react/loader`). A browser splits a class
 * attribute on spaces, so a group can never match a selector as written: the flat classes have
 * to be what reaches the page. The engine expands (groups.rs, through `expand`); this finds where.
 *
 * Only inside string literals: '…', "…" (JSX attribute values included) and the static pieces of
 * a `…` template (between its `${…}`s; a group can't straddle one). Code outside strings is never
 * touched, nor comments. A string is rewritten only when every class it expands to looks like a
 * class: a JS expression that happens to read `key:(a ? 1 : 2)` in a string stays as it is.
 * Line breaks inside a rewritten string are kept (padded after it), so line numbers don't move.
 */

/** A token a class could be: no quotes, braces, semicolons, angle brackets or question marks. */
const CLASS_TOKEN = /^[^\s'"`{};<>?\\]+$/;

/** `text` with its groups expanded, its outer whitespace and line count kept; `text` itself when there's nothing to do or it isn't class-like. */
export function expandInText(text: string, expand: (classes: string) => string): string {
  if (!text.includes(':(') || text.includes('\\')) return text;
  const lead = /^\s*/.exec(text)![0];
  const trail = /\s*$/.exec(text)![0];
  const middle = text.slice(lead.length, text.length - trail.length);
  if (!middle) return text;
  const expanded = expand(middle);
  if (expanded === middle) return text;
  const tokens = expanded.split(/\s+/).filter(Boolean);
  if (tokens.some((t) => !CLASS_TOKEN.test(t) || t.includes(':('))) return text;
  const lines = (middle.match(/\n/g) ?? []).length;
  return lead + expanded + (lines ? '\n'.repeat(lines) : '') + trail;
}

/**
 * `code` with the variant groups in its strings expanded, or null when nothing changed (the
 * caller then leaves the file alone). A small lexer: comments, the three kinds of string, and
 * template interpolations nested in templates (`${ a ? `x` : 'y' }`).
 */
export function rewriteVariantGroups(code: string, expand: (classes: string) => string): string | null {
  if (!code.includes(':(')) return null;
  let out = '';
  let changed = false;
  let i = 0;
  const n = code.length;
  // each open template's brace depth at its `${`: a `}` at that depth ends the interpolation
  const templates: number[] = [];
  let braces = 0;

  /** Reads a template's static text from `i` up to its closing backtick or the next `${`. */
  const templatePiece = () => {
    let text = '';
    while (i < n && code[i] !== '`' && !(code[i] === '$' && code[i + 1] === '{')) {
      if (code[i] === '\\') {
        text += code[i]! + (code[i + 1] ?? '');
        i += 2;
        continue;
      }
      text += code[i++];
    }
    const next = expandInText(text, expand);
    if (next !== text) changed = true;
    out += next;
    if (code[i] === '`') {
      out += '`';
      i++;
    } else if (i < n) {
      out += '${';
      i += 2;
      templates.push(braces);
      braces++;
    }
  };

  while (i < n) {
    const ch = code[i]!;
    const two = ch + (code[i + 1] ?? '');
    if (two === '//') {
      const end = code.indexOf('\n', i);
      const stop = end < 0 ? n : end;
      out += code.slice(i, stop);
      i = stop;
      continue;
    }
    if (two === '/*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end < 0 ? n : end + 2;
      out += code.slice(i, stop);
      i = stop;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < n && code[j] !== ch && code[j] !== '\n') j += code[j] === '\\' ? 2 : 1;
      // (a JSX attribute value may run over lines; a JS string can't, so a newline before the
      // closing quote means this wasn't one: an apostrophe in JSX text, say)
      if (code[j] === '\n' && ch === "'") {
        out += ch;
        i++;
        continue;
      }
      if (code[j] === '\n') while (j < n && code[j] !== ch) j++;
      const text = code.slice(i + 1, j);
      const next = expandInText(text, expand);
      if (next !== text) changed = true;
      out += ch + next + (code[j] ?? '');
      i = j + 1;
      continue;
    }
    if (ch === '`') {
      out += '`';
      i++;
      templatePiece();
      continue;
    }
    if (ch === '{') braces++;
    if (ch === '}') {
      braces--;
      if (templates.length && braces === templates[templates.length - 1]) {
        templates.pop();
        out += '}';
        i++;
        templatePiece();
        continue;
      }
    }
    out += ch;
    i++;
  }
  return changed ? out : null;
}
