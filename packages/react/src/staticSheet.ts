// The classes the page's kbach.css already defines. kb() leaves those to it: with a class in both
// sheets, the later runtime sheet would win every tie (a runtime `.grid` beat a static
// `lg:hidden`).
import { isLiveSheet } from './liveSheet';

// The sheet found last time. It's read again when it's replaced, or when it grows.
let owner: Node | null = null;
let readSheet: CSSStyleSheet | null = null;
let readRuleCount = -1;
let classes = new Set<string>();

const CLASS_IN_SELECTOR = /\.((?:\\[0-9a-fA-F]{1,6}\s?|\\.|[\w-])+)/g;

/** `hover\:bg-blue-6` -> `hover:bg-blue-6`, and hex escapes (`\31 `) to their character. */
function unescapeCssIdent(name: string): string {
  return name
    .replace(/\\([0-9a-fA-F]{1,6})\s?/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/\\(.)/g, '$1');
}

/** kbach.css is known by the `--kb-dark-mode` it writes on `:root`. */
function isKbachCss(sheet: CSSStyleSheet): boolean {
  const marksDarkMode = (rule: CSSRule) =>
    rule instanceof CSSStyleRule && rule.selectorText === ':root' && rule.cssText.includes('--kb-dark-mode');
  try {
    return Array.from(sheet.cssRules).some(marksDarkMode);
  } catch {
    return false; // a stylesheet from another site can't be read
  }
}

function collectClasses(rules: CSSRuleList, into: Set<string>): void {
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule) {
      for (const match of rule.selectorText.matchAll(CLASS_IN_SELECTOR)) into.add(unescapeCssIdent(match[1]!));
    } else if ('cssRules' in rule) {
      collectClasses((rule as CSSGroupingRule).cssRules, into);
    }
  }
}

function findKbachCss(): CSSStyleSheet | null {
  const known = owner && (owner as HTMLStyleElement).sheet;
  if (known && isKbachCss(known)) return known;

  const found = Array.from(document.styleSheets).find((sheet) => !isLiveSheet(sheet) && isKbachCss(sheet)) ?? null;
  owner = found?.ownerNode ?? null;
  return found;
}

/** Every class kbach.css defines. Empty without a kbach.css on the page. */
export function staticClasses(): Set<string> {
  if (typeof document === 'undefined') return classes;

  const sheet = findKbachCss();
  if (!sheet) {
    readSheet = null;
    classes = new Set();
    return classes;
  }
  if (sheet !== readSheet || sheet.cssRules.length !== readRuleCount) {
    readSheet = sheet;
    readRuleCount = sheet.cssRules.length;
    classes = new Set();
    collectClasses(sheet.cssRules, classes);
  }
  return classes;
}

/** For tests: forgets the sheet. */
export function forgetStaticSheet(): void {
  owner = null;
  readSheet = null;
  readRuleCount = -1;
  classes = new Set();
}
