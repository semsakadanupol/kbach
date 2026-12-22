/**
 * Adds `<style>` rules for Expo Web's `[data-kb~="..."]` selectors (see nativeBridge.web.ts), in
 * cascade order. A copy of @kbach/react's kb.ts injector, so this package doesn't depend on
 * @kbach/react. No reset: react-native-web has its own.
 *
 * On a server (Expo Web's "server" and "static" output) there's no page to add to: the rules are
 * kept instead, in the same order, and `<KbachStyles />` writes them into the HTML.
 */

/** Rules in cascade order: sorted by `order` (stable), so which rule wins a tie depends on the registry, not on which class came first. */
class OrderedRules {
  readonly keys: string[] = [];
  readonly orderByKey = new Map<string, number>();

  has(rule: string): boolean {
    return this.orderByKey.has(rule);
  }

  /** First position whose order is strictly greater than `order`. */
  insertionIndex(order: number): number {
    let lo = 0;
    let hi = this.keys.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this.orderByKey.get(this.keys[mid]!)! > order) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  add(rule: string, order: number, at: number): void {
    this.keys.splice(at, 0, rule);
    this.orderByKey.set(rule, order);
  }
}

let styleEl: HTMLStyleElement | null = null;
const pageRules = new OrderedRules();

// A server keeps every rule it has seen, for every request: CSS for a class the page doesn't use
// does no harm. The cap keeps a server that sees endless arbitrary values (`bg-[#...]`) from growing
// without end; past it, the browser still adds what's missing as it loads.
const SERVER_RULE_LIMIT = 10_000;
const serverRules = new OrderedRules();

function getStyleEl(): HTMLStyleElement {
  if (styleEl) return styleEl;
  styleEl = document.createElement('style');
  styleEl.setAttribute('data-kbach-rn', '');
  document.head.appendChild(styleEl);
  return styleEl;
}

export function injectRule(rule: string, order: number): void {
  if (typeof document === 'undefined') {
    if (!serverRules.has(rule) && serverRules.keys.length < SERVER_RULE_LIMIT) {
      serverRules.add(rule, order, serverRules.insertionIndex(order));
    }
    return;
  }
  if (pageRules.has(rule)) return; // already live — no-op

  const sheet = getStyleEl().sheet;
  if (!sheet) return;

  const idx = pageRules.insertionIndex(order);
  try {
    sheet.insertRule(rule, idx);
  } catch {
    // Invalid/unsupported rule text — skip rather than crash rendering, and
    // don't mark it as tracked so a later, valid re-attempt isn't blocked.
    return;
  }
  pageRules.add(rule, order, idx);
}

/**
 * The rules a server has collected, as one stylesheet, for `<KbachStyles />`. Empty in a browser.
 * `<` becomes the CSS escape `\3c ` (the same character to CSS, in strings and selectors alike), so
 * a class such as `content-['</style>']` can't end the `<style>` tag in the HTML.
 */
export function serverCss(): string {
  return serverRules.keys.join('\n').replace(/</g, '\\3c ');
}
