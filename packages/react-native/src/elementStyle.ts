/** The `style` of one element on native, from its classes, its state and its own `style` prop. */
import { Pressable } from 'react-native';
import type { PressableStateCallbackType } from 'react-native';
import { getDynamicToken } from './dynamicTokens';
import { withoutPercentSizes } from './layoutCalc';
import type { StyleObject } from './nativeBridge';
import { settleStateVariants, type ElementStates, type Props } from './stateVariants';

export type ResolveStyleFn = (classString: string, pressed?: boolean) => StyleObject;

/** What an element's style is made from. */
export interface StyleSource {
  resolveStyle: ResolveStyleFn;
  /** Its classes, with groups and compose names expanded. */
  classes: string;
  /** Its own `style` prop. */
  userStyle: unknown;
  /** Its other props, which `data-[...]:`, `aria-[...]:` and `aria-*` read. */
  props: Props;
  states: ElementStates;
  /** Its measured percentage sizes (see reactiveElement.ts), which win over the classes. */
  sizes?: Record<string, number | string>;
}

/**
 * The element's `style` prop.
 *
 * Only Pressable knows the press state, so its style is a function (`style={({ pressed }) => ...}`)
 * and `active:` follows it. For other types `active:` never holds.
 */
export function styleFor(type: unknown, source: StyleSource): unknown {
  if (type !== Pressable) return resolve(source, false);
  return ({ pressed }: PressableStateCallbackType) => resolve(source, pressed);
}

function resolve(source: StyleSource, pressed: boolean): unknown {
  const settled = settleStateVariants(source.classes, source.states, source.props);
  const classes = withoutPercentSizes(fillDynamicTokens(settled));
  const style = source.resolveStyle(classes, pressed) as Record<string, unknown>;
  if (source.sizes) Object.assign(style, source.sizes);

  const { userStyle } = source;
  if (userStyle === undefined) return style;
  return [style, typeof userStyle === 'function' ? userStyle({ pressed }) : userStyle];
}

// A `var(--token-name)` anywhere in a className: the same syntax as CSS, so one className works on
// the web and on native.
const DYNAMIC_TOKEN_RE = /var\(--([a-zA-Z0-9-]+)\)/g;

export const usesDynamicTokens = (classes: string) => classes.includes('var(--');

/**
 * Replaces each `var(--name)` whose name was set with `setDynamicToken()` with its current value.
 * Then `w-[var(--sidebar-width)]` is an ordinary arbitrary value like `w-[240px]`. A name that was
 * never set stays as it is and gets the usual "not a valid native value" warning.
 */
function fillDynamicTokens(classes: string): string {
  if (!usesDynamicTokens(classes)) return classes;
  return classes.replace(DYNAMIC_TOKEN_RE, (whole, name: string) => getDynamicToken(name) ?? whole);
}
