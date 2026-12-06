/**
 * Decides whether offering className completions at the cursor makes
 * sense at all — a much lower-stakes question than `scanTokens.ts`'s
 * diagnostic scanning: a false positive here just means completions pop
 * up somewhere unhelpful (dismissed by typing anything else), never a
 * visible, misleading error marker. So this is deliberately a looser
 * heuristic, bounded to a lookback window for cost, not a real parser.
 */

import { readHtmlTag } from './scanTokens';

const LOOKBACK_LIMIT = 2000;
const CALL_NAME_LOOKBACK = 80;

const ATTR_BEFORE_QUOTE_RE = /\b(?:className|kb)\s*=\s*$/;
const CALL_NAME_RE = /\b(?:clsx|cn|classnames|cx|kb)\(/;

/** `textBeforeCursor` should be the document text up to (not including) the cursor offset. */
export function isInsideClassNameContext(textBeforeCursor: string): boolean {
  const window = textBeforeCursor.slice(Math.max(0, textBeforeCursor.length - LOOKBACK_LIMIT));

  let quote: string | null = null;
  let quoteStart = -1;
  for (let i = 0; i < window.length; i++) {
    const ch = window[i];
    if (ch === '\\' && quote !== null) {
      i++; // Skip the escaped character — an escaped quote never closes the string.
      continue;
    }
    if (quote === null && (ch === '"' || ch === "'" || ch === '`')) {
      quote = ch;
      quoteStart = i;
    } else if (ch === quote) {
      quote = null;
    }
  }

  if (quote === null) return false; // Not currently inside an open string at the cursor.

  const beforeQuote = window.slice(0, quoteStart);
  if (ATTR_BEFORE_QUOTE_RE.test(beforeQuote)) return true;

  const nearWindow = beforeQuote.slice(Math.max(0, beforeQuote.length - CALL_NAME_LOOKBACK));
  return CALL_NAME_RE.test(nearWindow);
}

// `classList.add('…` / `remove` / `toggle` / `replace`, read in an HTML page's scripts (scanTokens.ts)
const CLASS_LIST_CALL_RE = /\bclassList\s*\.\s*(?:add|remove|toggle|replace)\s*\(\s*(?:(["'])[^"'\n]*\1\s*,\s*)*(["'])[^"'\n]*$/;

/**
 * The same question for an HTML page (2026-12-06). Its text isn't JS: an apostrophe in prose
 * ("Don't") would open a "string" for the scan above, so a page is read as tags instead. Yes when
 * the cursor is inside the value of a tag's `class` attribute (`<div class="p-4 |`), or, inside an
 * inline `<script>`, in a JS class context or a `classList.add('` call. Never in a comment.
 */
export function isInsideHtmlClassContext(textBeforeCursor: string): boolean {
  const lower = textBeforeCursor.toLowerCase();
  if (lower.lastIndexOf('<!--') > lower.lastIndexOf('-->')) return false;
  const scriptOpen = lower.lastIndexOf('<script');
  if (scriptOpen !== -1 && scriptOpen > lower.lastIndexOf('</script')) {
    const tag = readHtmlTag(textBeforeCursor, scriptOpen);
    if (tag && !tag.open) {
      const body = textBeforeCursor.slice(tag.end);
      return isInsideClassNameContext(body) || CLASS_LIST_CALL_RE.test(body.slice(-LOOKBACK_LIMIT));
    }
  }
  const lt = textBeforeCursor.lastIndexOf('<');
  if (lt === -1) return false;
  const tag = readHtmlTag(textBeforeCursor, lt);
  const last = tag?.attributes[tag.attributes.length - 1];
  return !!tag && tag.open && !!last && last.name === 'class' && !!last.value?.open;
}
