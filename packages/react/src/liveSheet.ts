// The `<style data-kbach>` that kb() adds its rules to, and the reset before it.
import { BASE_RESET, RESET_STYLE_ID } from './reset';

let styleEl: HTMLStyleElement | null = null;

// The sheet's rules, kept sorted by `order` (stable), so which rule wins a tie depends on the
// utility, not on which kb() call came first.
const liveRules: string[] = [];
const orderOf = new Map<string, number>();

/** Whether `sheet` is the one kb() writes to. */
export function isLiveSheet(sheet: CSSStyleSheet): boolean {
  return sheet === styleEl?.sheet;
}

function getStyleEl(): HTMLStyleElement {
  if (styleEl) return styleEl;
  styleEl = document.createElement('style');
  styleEl.setAttribute('data-kbach', '');
  document.head.appendChild(styleEl);
  return styleEl;
}

/** Where a rule of this order goes: after every rule with the same order or a lower one. */
function positionFor(order: number): number {
  let low = 0;
  let high = liveRules.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (orderOf.get(liveRules[middle]!)! > order) high = middle;
    else low = middle + 1;
  }
  return low;
}

/** Adds a rule at its place in the cascade. Nothing happens when it's already there. */
export function injectRule(rule: string, order: number): void {
  if (orderOf.has(rule)) return;

  const sheet = getStyleEl().sheet;
  if (!sheet) return;

  const position = positionFor(order);
  try {
    sheet.insertRule(rule, position);
  } catch {
    // A rule this browser doesn't support. Skipped rather than crash the render, and not recorded.
    return;
  }
  liveRules.splice(position, 0, rule);
  orderOf.set(rule, order);
}

let resetChecked = false;

/**
 * Puts the reset in its own `<style>`, before every rule, once. Skipped when `<KbachReset/>` or
 * kbach.css already put it on the page.
 */
export function ensureResetInjected(): void {
  if (resetChecked) return;
  resetChecked = true;
  if (document.getElementById(RESET_STYLE_ID)) return;

  const el = document.createElement('style');
  el.id = RESET_STYLE_ID;
  el.textContent = BASE_RESET;
  document.head.insertBefore(el, document.head.firstChild);
}

/** For tests: takes both `<style>` tags off the page and forgets them. */
export function resetLiveSheet(): void {
  liveRules.length = 0;
  orderOf.clear();
  styleEl?.remove();
  styleEl = null;
  resetChecked = false;
  document.getElementById(RESET_STYLE_ID)?.remove();
}
