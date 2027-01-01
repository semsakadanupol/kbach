/**
 * The variants that read an element's own props and state: `hover:`, `focus:`, `disabled:`,
 * `data-[...]:`, `aria-[...]:` and the aria shortcuts. They are settled here, before resolveStyle:
 * they aren't part of its cache key (class string, pressed, color scheme, width).
 *
 * The data and aria ones read props (`data-key`, `aria-key`), as on the web they read attributes. A
 * prop change re-renders the element anyway, so they need no subscription.
 *
 * Only this element's props count: native has no `group-disabled:`. So in `<Pressable
 * disabled><Text className="disabled:...">` the Text's `disabled:` never holds. See the package's
 * AGENTS.md, "Variants".
 */
import { splitRespectingBrackets } from './jsEngine/parser';

export type Props = Record<string, unknown>;

export interface ElementStates {
  hover: boolean;
  focus: boolean;
  disabled: boolean;
}

// The 9 static aria-* shortcuts from registry.rs's MODIFIERS table. Keep the two lists the same.
const ARIA_SHORTCUTS = new Set([
  'aria-checked', 'aria-disabled', 'aria-expanded', 'aria-hidden',
  'aria-pressed', 'aria-readonly', 'aria-required', 'aria-selected', 'aria-busy',
]);

/**
 * Same as `STATE_HOLD_MARKER` in resolve_style.rs. A state variant that holds is replaced with
 * this, not removed, so it still counts toward specificity. Both engines treat `_kbon` as always
 * true, so a held `hover:bg-x` beats a plain `bg-y` in either order, like `dark:`.
 */
const STATE_HOLD_MARKER = '_kbon';

// A variant can follow the start, a space, or another variant's ":" ("sm:hover:bg-red-6").
const HOVER_RE = /(^|\s|:)hover:/;
const FOCUS_RE = /(^|\s|:)focus:/;
/** A quick check before splitting each class. Too many matches only cost that. */
const ANY_STATE_RE = new RegExp(
  `(^|\\s|:)(hover|focus|disabled|${[...ARIA_SHORTCUTS].join('|')}):|data-\\[|aria-\\[`,
);

export const usesHover = (classes: string) => HOVER_RE.test(classes);
export const usesFocus = (classes: string) => FOCUS_RE.test(classes);

/**
 * Keeps each class whose state variants all hold, with those variants replaced by
 * `STATE_HOLD_MARKER`, and drops the others: React Native's flat style has no cascade, so a class
 * that doesn't apply has to go. Classes without a state variant pass through.
 *
 * The order is kept. resolveStyle settles a clash by specificity, then by order: `hover:bg-blue-6`
 * beats `bg-red-6` either way round; two equally specific classes go last-wins.
 */
export function settleStateVariants(classes: string, states: ElementStates, props: Props): string {
  if (!ANY_STATE_RE.test(classes)) return classes;
  const kept: string[] = [];
  for (const token of classes.split(/\s+/)) {
    const settled = token && settleToken(token, states, props);
    if (settled) kept.push(settled);
  }
  return kept.join(' ');
}

function settleToken(token: string, states: ElementStates, props: Props): string | null {
  const parts = splitRespectingBrackets(token);
  const utility = parts.pop() ?? '';
  const variants: string[] = [];
  for (const variant of parts) {
    const holds = stateHolds(variant, states, props);
    if (holds === false) return null;
    variants.push(holds === null ? variant : STATE_HOLD_MARKER);
  }
  return [...variants, utility].join(':');
}

/** Whether a state variant holds now. `null` for any other variant. */
function stateHolds(variant: string, states: ElementStates, props: Props): boolean | null {
  if (variant === 'hover' || variant === 'focus' || variant === 'disabled') return states[variant];
  // A real boolean, or the text "true".
  if (ARIA_SHORTCUTS.has(variant)) return props[variant] === true || props[variant] === 'true';
  for (const prefix of ['data-', 'aria-']) {
    const condition = insideBrackets(variant, prefix);
    if (condition !== null) return propMatches(props, prefix, condition);
  }
  return null;
}

/** `data-[state=open]` with the prefix `data-` gives `state=open`. Same as registry.rs's `bracket_content`. */
function insideBrackets(variant: string, prefix: string): string | null {
  const rest = variant.slice(prefix.length);
  const matches = variant.startsWith(prefix) && rest.startsWith('[') && rest.endsWith(']');
  return matches ? rest.slice(1, -1) : null;
}

/**
 * `state=open` holds when the prop `data-state` is "open", compared as text, since a class name is
 * always text. `state` alone holds when the prop is set to anything true.
 */
function propMatches(props: Props, prefix: string, condition: string): boolean {
  const equals = condition.indexOf('=');
  if (equals === -1) return Boolean(props[prefix + condition]);
  const key = condition.slice(0, equals);
  const value = condition.slice(equals + 1);
  return String(props[prefix + key]) === value;
}
