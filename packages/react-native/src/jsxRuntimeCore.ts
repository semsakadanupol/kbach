/**
 * The `className` handling behind jsx-runtime.tsx, for native only. Expo Web uses
 * jsxRuntimeCoreWeb.ts, where classes become real CSS that reacts to the page by itself.
 */
import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { Fragment, useCallback, useRef, useState, useSyncExternalStore } from 'react';
import { Pressable, useWindowDimensions } from 'react-native';
import type { ReactElement } from 'react';
import type { LayoutChangeEvent, PressableStateCallbackType } from 'react-native';
import type { StyleObject } from './nativeBridge';
import { getGlobalDarkMode, subscribeGlobalDarkMode } from './darkModeStore';
import { getTheme } from './theme';
import { classStringUsesModeAwareColor } from './jsEngine/resolvers/color';
import { getDynamicToken, subscribeDynamicTokens, getDynamicTokensVersion } from './dynamicTokens';
import { parsePercentRelativeExpr, type PercentRelativeExpr } from './layoutCalc';
import { splitRespectingBrackets } from './jsEngine/parser';
import { expandVariantGroups } from './jsEngine/groups';
import { expandComposeClasses } from './jsEngine/compose';

export { Fragment };
export type { JSX } from 'react';

export type ResolveStyleFn = (classString: string, pressed?: boolean) => StyleObject;

// A `var(--token-name)` anywhere in a className: the same syntax as CSS, so one className works on
// the web and on native.
const DYNAMIC_TOKEN_MATCH_RE = /var\(--([a-zA-Z0-9-]+)\)/g;

/**
 * Replaces each `var(--name)` whose name was set with `setDynamicToken()` with its current value,
 * before `resolveStyle()`. Then `w-[var(--sidebar-width)]` is an ordinary arbitrary value like
 * `w-[240px]`. A name that was never set stays as it is and gets the usual "not a valid native
 * value" warning.
 */
function substituteDynamicTokens(classStrRaw: string): string {
  if (!classStrRaw.includes('var(--')) return classStrRaw;
  return classStrRaw.replace(DYNAMIC_TOKEN_MATCH_RE, (whole, name: string) => {
    const value = getDynamicToken(name);
    return value ?? whole;
  });
}

// A quick check before parsing every token, matching what parsePercentRelativeExpr accepts:
// `w-[...]` or `h-[...]` with a calc, min, max or clamp that has a `%`. `.*` rather than `[^)]*`,
// so nested parentheses (`w-[calc((100%/2)-10px)]`) match. Too many matches only cost a parse; too
// few would drop the feature.
const PERCENT_RELATIVE_CALC_HINT_RE = /[wh]-\[(calc|min|max|clamp)\(.*%.*\)\]/;

/** Every `w-[calc(...)]`/`h-[calc(...)]`/`w-[min(...)]`/`max(...)`/`clamp(...)` token in `classStrRaw` that resolves via `parsePercentRelativeExpr` — usually 0, at most 2 (one per property). */
function extractPercentRelativeCalcs(classStrRaw: string): PercentRelativeExpr[] {
  const found: PercentRelativeExpr[] = [];
  for (const token of classStrRaw.split(/\s+/)) {
    const parsed = parsePercentRelativeExpr(token);
    if (parsed) found.push(parsed);
  }
  return found;
}

/** Removes every token `extractPercentRelativeCalcs` would also match — these are handled entirely here (see `ReactiveElement`'s own `onLayout` handling) and must never reach `resolveStyle()`, which would otherwise drop them with a warning it has no way to know is being handled another way. */
function stripPercentRelativeCalcTokens(classStrRaw: string): string {
  return classStrRaw
    .split(/\s+/)
    .filter((token) => token && parsePercentRelativeExpr(token) === null)
    .join(' ');
}

// hover:, focus:, disabled:, data-[...]:, aria-[...]: and the aria-* shortcuts are handled here,
// before resolveStyle. They read the element's own props and state, which aren't part of
// resolveStyle's cache key (class string, pressed, color scheme, width). A class is kept, with those variants replaced, when they all hold, and dropped when one
// doesn't.
//
// data-[...]:, aria-[...]: and the aria-* shortcuts read the element's own props (`data-key`,
// `aria-key`), as on the web they read the element's attributes. A prop change re-renders the
// element anyway, so they need no subscription.
const STATE_MODIFIER_NAMES = new Set(['hover', 'focus', 'disabled']);

// The 9 static aria-* shortcuts from registry.rs's MODIFIERS table. Keep the two lists the same.
const STATIC_ARIA_SHORTCUT_NAMES = new Set([
  'aria-checked', 'aria-disabled', 'aria-expanded', 'aria-hidden',
  'aria-pressed', 'aria-readonly', 'aria-required', 'aria-selected', 'aria-busy',
]);

interface ElementStates {
  hover: boolean;
  focus: boolean;
  disabled: boolean;
}

// A quick check before splitting each token. A variant can follow the start, a space, or another
// variant's ":" ("sm:dark:bg-red-6"); checking only the start or a space misses chained variants.
// The same holds for every check below. data-\[ and aria-\[ only check the start; the real parse
// below handles the rest.
const STATE_MODIFIER_HINT_RE =
  /(^|\s|:)(hover|focus|disabled|aria-checked|aria-disabled|aria-expanded|aria-hidden|aria-pressed|aria-readonly|aria-required|aria-selected|aria-busy):|data-\[|aria-\[/;

/** Strips `prefix` then a `[...]` bracket pair — same shape as registry.rs's own `bracket_content`, ported here for `data-[...]`/`aria-[...]` parsing. */
function bracketContent(name: string, prefix: string): string | null {
  if (!name.startsWith(prefix)) return null;
  const rest = name.slice(prefix.length);
  if (!rest.startsWith('[') || !rest.endsWith(']')) return null;
  return rest.slice(1, -1);
}

/** `key=value` (or a bare `key`) inner content -> whether that condition currently holds against `hostRest`'s own prop of the same name — `data-[state=open]` reads `hostRest['data-state']`, `aria-[expanded=true]` reads `hostRest['aria-expanded']`. A bare key (no "="): truthy-presence check. With a value: string-compared, since the value as written in the class name is always text. */
function evalAttrCondition(hostRest: Record<string, unknown>, attrPrefix: string, inner: string): boolean {
  const eqIdx = inner.indexOf('=');
  if (eqIdx === -1) return Boolean(hostRest[`${attrPrefix}${inner}`]);
  const key = inner.slice(0, eqIdx);
  const value = inner.slice(eqIdx + 1);
  return String(hostRest[`${attrPrefix}${key}`]) === value;
}

/** Real boolean `true`, or (an aria-/data- prop sometimes arrives as a plain string rather than a real boolean) the literal string `"true"` — either counts as "yes" for a static aria-* shortcut. */
function isAriaTruthy(value: unknown): boolean {
  return value === true || value === 'true';
}

/**
 * Whether one variant holds, for the variants that read this element's own state or props; `null`
 * for any other variant.
 *
 * Only this element's props count: native has no `group-disabled:`. So in `<Pressable
 * disabled><Text className="disabled:...">` the Text's `disabled:` never holds. See the package's
 * AGENTS.md, "Variants".
 */
function propBasedModifierState(name: string, states: ElementStates, hostRest: Record<string, unknown>): boolean | null {
  if (STATE_MODIFIER_NAMES.has(name)) return states[name as keyof ElementStates];
  if (STATIC_ARIA_SHORTCUT_NAMES.has(name)) return isAriaTruthy(hostRest[name]);
  const dataInner = bracketContent(name, 'data-');
  if (dataInner !== null) return evalAttrCondition(hostRest, 'data-', dataInner);
  const ariaInner = bracketContent(name, 'aria-');
  if (ariaInner !== null) return evalAttrCondition(hostRest, 'aria-', ariaInner);
  return null;
}

/**
 * Same as `STATE_HOLD_MARKER` in resolve_style.rs. A state variant that holds is replaced with
 * this, not removed, so it still counts toward specificity. Both engines treat `_kbon` as always
 * true, so a held `hover:bg-x` beats a plain `bg-y` in either order, like `dark:`.
 */
const STATE_HOLD_MARKER = '_kbon';

/**
 * Replaces each variant named in `namesToReplace` with `STATE_HOLD_MARKER` in an already split
 * `[...variants, utility]` array. Replacing, not deleting, keeps the specificity.
 */
function markSatisfiedStateModifiers(parts: string[], namesToReplace: Set<string>): string {
  const utility = parts[parts.length - 1] ?? '';
  const modifiers = parts.slice(0, -1).map((m) => (namesToReplace.has(m) ? STATE_HOLD_MARKER : m));
  return [...modifiers, utility].join(':');
}

/**
 * For each class that uses a state variant: keep it, with those variants replaced by
 * `STATE_HOLD_MARKER`, when they all hold; drop it otherwise. React Native's flat style has no
 * cascade, so a class that doesn't apply has to go. Other classes pass through.
 *
 * The order is kept. resolveStyle settles a clash by specificity, then by order: `hover:bg-blue-6`
 * beats `bg-red-6` either way round; two equally specific classes go last-wins.
 */
function substituteStateModifiers(classStrRaw: string, states: ElementStates, hostRest: Record<string, unknown>): string {
  if (!STATE_MODIFIER_HINT_RE.test(classStrRaw)) return classStrRaw;
  const kept: string[] = [];
  for (const token of classStrRaw.split(/\s+/)) {
    if (!token) continue;
    const parts = splitRespectingBrackets(token);
    const modifiers = parts.slice(0, -1);
    const resolved = modifiers.map((m) => [m, propBasedModifierState(m, states, hostRest)] as const);
    const required = resolved.filter(([, v]) => v !== null);
    if (required.length === 0) {
      kept.push(token);
      continue;
    }
    if (required.every(([, v]) => v === true)) {
      const requiredNames = new Set(required.map(([m]) => m));
      kept.push(markSatisfiedStateModifiers(parts, requiredNames));
    }
  }
  return kept.join(' ');
}

function makeElement(
  isStaticChildren: boolean,
  type: unknown,
  props: Record<string, unknown>,
  key: string | undefined,
): ReactElement {
  return (isStaticChildren ? _jsxs : _jsx)(type as any, props as any, key) as ReactElement;
}

/**
 * Resolves `classStrRaw` for a press state and merges in `userStyle`. `layoutOverrides` (only for
 * percentage calc and min/max/clamp tokens; see `ReactiveElement`) is merged on top; those tokens
 * are removed before resolveStyle sees them.
 *
 * `states` defaults to all false. `disabled` comes from the element's own prop. Only
 * `ReactiveElement` tracks `hover` and `focus`, so the plain path never treats them as active.
 * `hostRest` is the element's other props, read for data-[...]:, aria-[...]: and aria-*.
 */
function resolvedStyleFor(
  resolveStyle: ResolveStyleFn,
  classStrRaw: string,
  userStyle: unknown,
  pressed: boolean,
  hostRest: Record<string, unknown>,
  layoutOverrides?: Record<string, number | string>,
  states: ElementStates = { hover: false, focus: false, disabled: false },
): unknown {
  const stateResolved = substituteStateModifiers(classStrRaw, states, hostRest);
  const cleaned = stripPercentRelativeCalcTokens(substituteDynamicTokens(stateResolved));
  const resolved = resolveStyle(cleaned, pressed) as Record<string, unknown>;
  if (layoutOverrides) {
    Object.assign(resolved, layoutOverrides);
  }
  if (userStyle === undefined) {
    return resolved;
  }
  if (typeof userStyle === 'function') {
    return [resolved, (userStyle as (state: PressableStateCallbackType) => unknown)({ pressed })];
  }
  return [resolved, userStyle];
}

// `(^|\s|:)` so a chained variant ("sm:dark:") is found too.
const DARK_MODIFIER_RE = /(^|\s|:)dark:/;
// `min-[...]:` and `max-[...]:`, any width.
const ARBITRARY_WIDTH_RE = /(^|\s|:)(min|max)-\[[^\]]*\]:/;
// Every variant's name, to look up in the theme's screens. `not-`, `min-` and `max-` come off first.
const VARIANT_NAME_RE = /(?:^|\s|:)(?:not-)?(?:min-|max-)?([\w-]+)(?=:)/g;
/**
 * Whether the class string depends on the window's width, so the element must follow it: a phone
 * turned, a foldable opened, a split screen. The names come from the theme (`md:`, `max-md:`,
 * `not-md:`, your own `tablet:`), the same ones resolveStyle.ts reads.
 */
function usesWidth(classStrRaw: string): boolean {
  if (!classStrRaw.includes(':')) return false;
  if (ARBITRARY_WIDTH_RE.test(classStrRaw)) return true;
  const { screens } = getTheme();
  for (const [, name] of classStrRaw.matchAll(VARIANT_NAME_RE)) {
    if (Object.prototype.hasOwnProperty.call(screens, name)) return true;
  }
  return false;
}
const HOVER_MODIFIER_RE = /(^|\s|:)hover:/;
const FOCUS_MODIFIER_RE = /(^|\s|:)focus:/;
/**
 * Whether the class string uses a `{ light, dark }` theme color through a plain class
 * (`bg-surface`). The text alone can't show it; the theme can. Uses the same
 * `classStringUsesModeAwareColor` as the JS engine: one lookup per color class, no resolve call.
 *
 * Without it, a theme toggle updates only the screen that re-renders; other mounted screens keep
 * the old color.
 */
function usesModeAwareColor(classStrRaw: string): boolean {
  return classStringUsesModeAwareColor(classStrRaw, getTheme());
}

interface ReactiveProps {
  hostType: unknown;
  hostRest: Record<string, unknown>;
  /** the class string, variant groups expanded (what everything here reads) */
  classStrRaw: string;
  /** the `className` prop as written, put back on the outgoing props */
  classNameProp: string;
  userStyle: unknown;
  resolveStyle: ResolveStyleFn;
  elementKey: string | undefined;
  isStaticChildren: boolean;
}

/**
 * Elements with `dark:`, breakpoints, `var(--x)`, a mode-aware color, `hover:`/`focus:` or a
 * percentage size are wrapped in this component. `jsx()` is a plain function and can't use hooks,
 * so on its own it reads dark mode and the width once. This component subscribes to darkModeStore,
 * dynamicTokens and `useWindowDimensions()`, and re-renders with a new `style` on the same host
 * element, without a remount, like any other style prop change. The subscriptions are always made,
 * so the hook list never changes.
 *
 * Percentage sizes (`w-[calc(...%...)]`, and min/max/clamp with a `%`; see layoutCalc.ts) have no
 * store: the value depends on the element's layout. The first render uses `'100%'` to get an
 * `onLayout`; then `measuredBasis` holds the parent size and the next render uses the real number.
 * It measures again only when the window size changes, not on every `onLayout` (see `measure`).
 */
function ReactiveElement({
  hostType,
  hostRest,
  classStrRaw,
  classNameProp,
  userStyle,
  resolveStyle,
  elementKey,
  isStaticChildren,
}: ReactiveProps): ReactElement {
  useSyncExternalStore(subscribeGlobalDarkMode, getGlobalDarkMode);
  useSyncExternalStore(subscribeDynamicTokens, getDynamicTokensVersion);
  // The width value is needed for the reset below.
  const windowSize = useWindowDimensions();

  const [measuredBasis, setMeasuredBasis] = useState<{ width: number; height: number } | null>(null);
  // When the window size changes (rotation, split screen), reset `measuredBasis` so the next render
  // measures at '100%' again. Done during render, not in an effect, so the old size isn't shown for
  // one more frame.
  const lastWindowSizeRef = useRef(windowSize);
  if (lastWindowSizeRef.current.width !== windowSize.width || lastWindowSizeRef.current.height !== windowSize.height) {
    lastWindowSizeRef.current = windowSize;
    if (measuredBasis !== null) {
      setMeasuredBasis(null);
    }
  }
  const measure = useCallback((e: LayoutChangeEvent) => {
    // Only the first onLayout after a reset measures the parent. Later ones are caused by applying
    // the computed size; using them would shrink the width every frame (390 → 342 → 294 …). So a
    // parent that resizes without a window change isn't followed.
    const { width: w, height: h } = e.nativeEvent.layout;
    setMeasuredBasis((prev) => (prev === null ? { width: w, height: h } : prev));
  }, []);

  // hover: and focus: are kept as local state (see `substituteStateModifiers`). The hooks are
  // always called; the event props are only added when the className uses hover: or focus:.
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);

  const percentCalcs = extractPercentRelativeCalcs(classStrRaw);
  let layoutOverrides: Record<string, number | string> | undefined;
  let hostRestWithLayout = hostRest;
  if (percentCalcs.length > 0) {
    layoutOverrides = {};
    for (const calc of percentCalcs) {
      const basis = measuredBasis?.[calc.property];
      layoutOverrides[calc.property] = basis === undefined ? '100%' : calc.resolve(basis);
    }
    // Calls the caller's own onLayout too, instead of replacing it.
    const userOnLayout = hostRest.onLayout as ((e: LayoutChangeEvent) => void) | undefined;
    hostRestWithLayout = {
      ...hostRest,
      onLayout: userOnLayout
        ? (e: LayoutChangeEvent) => {
            measure(e);
            userOnLayout(e);
          }
        : measure,
    };
  }

  // `onHoverIn`/`onHoverOut` fire with a pointer (mouse, trackpad), never on touch only. Other host
  // types ignore them. The caller's own handlers are still called.
  if (HOVER_MODIFIER_RE.test(classStrRaw)) {
    const userOnHoverIn = hostRestWithLayout.onHoverIn as ((e: unknown) => void) | undefined;
    const userOnHoverOut = hostRestWithLayout.onHoverOut as ((e: unknown) => void) | undefined;
    hostRestWithLayout = {
      ...hostRestWithLayout,
      onHoverIn: (e: unknown) => {
        setIsHovered(true);
        userOnHoverIn?.(e);
      },
      onHoverOut: (e: unknown) => {
        setIsHovered(false);
        userOnHoverOut?.(e);
      },
    };
  }
  if (FOCUS_MODIFIER_RE.test(classStrRaw)) {
    const userOnFocus = hostRestWithLayout.onFocus as ((e: unknown) => void) | undefined;
    const userOnBlur = hostRestWithLayout.onBlur as ((e: unknown) => void) | undefined;
    hostRestWithLayout = {
      ...hostRestWithLayout,
      onFocus: (e: unknown) => {
        setIsFocused(true);
        userOnFocus?.(e);
      },
      onBlur: (e: unknown) => {
        setIsFocused(false);
        userOnBlur?.(e);
      },
    };
  }

  const states: ElementStates = { hover: isHovered, focus: isFocused, disabled: hostRest.disabled === true };

  const finalStyle =
    hostType === Pressable
      ? (state: PressableStateCallbackType) =>
          resolvedStyleFor(resolveStyle, classStrRaw, userStyle, state.pressed, hostRest, layoutOverrides, states)
      : resolvedStyleFor(resolveStyle, classStrRaw, userStyle, false, hostRest, layoutOverrides, states);

  // className is put back on the props alongside the computed style — see
  // processElement's own doc comment on this same pattern for why.
  return makeElement(
    isStaticChildren,
    hostType,
    { ...hostRestWithLayout, className: classNameProp, style: finalStyle },
    elementKey,
  );
}

/** The class string with groups and compose names expanded (cached per string, for the current theme). */
const flatCache = new Map<string, string>();
let flatCacheTheme: unknown = null;
function flatClasses(classNameProp: string): string {
  const theme = getTheme();
  if (!theme.compose && !classNameProp.includes(':(')) return classNameProp;
  if (theme !== flatCacheTheme) {
    flatCache.clear();
    flatCacheTheme = theme;
  }
  let flat = flatCache.get(classNameProp);
  if (flat === undefined) {
    flat = expandComposeClasses(classNameProp.includes(':(') ? expandVariantGroups(classNameProp) : classNameProp, theme.compose);
    if (flatCache.size >= 500) flatCache.clear();
    flatCache.set(classNameProp, flat);
  }
  return flat;
}

function processElement(
  resolveStyle: ResolveStyleFn,
  type: unknown,
  rawProps: Record<string, unknown> | null,
  key: string | undefined,
  isStaticChildren: boolean,
): ReactElement {
  if (type === null || typeof type === 'symbol' || !rawProps) {
    return makeElement(isStaticChildren, type, rawProps ?? {}, key);
  }

  const { className: classNameProp, style: userStyle, ...rest } = rawProps;

  // Not a plain string (undefined, or a function-valued className some
  // third-party component might use its own way) — not ours to resolve.
  if (typeof classNameProp !== 'string') {
    return makeElement(isStaticChildren, type, rawProps, key);
  }

  // Variant groups and compose names become flat classes first, so the checks below see every
  // variant (`active:(dark:bg-x)` must still update on a theme toggle).
  const classStrRaw = flatClasses(classNameProp);

  // `type` can be a host component (View, Text, Pressable …) or your own component, and jsx() can't
  // tell which. So `className` is passed on next to the computed `style`: host components ignore
  // it, and your component gets it.

  if (
    DARK_MODIFIER_RE.test(classStrRaw) ||
    usesWidth(classStrRaw) ||
    HOVER_MODIFIER_RE.test(classStrRaw) ||
    FOCUS_MODIFIER_RE.test(classStrRaw) ||
    classStrRaw.includes('var(--') ||
    PERCENT_RELATIVE_CALC_HINT_RE.test(classStrRaw) ||
    usesModeAwareColor(classStrRaw)
  ) {
    return _jsx(
      ReactiveElement,
      { hostType: type, hostRest: rest, classStrRaw, classNameProp, userStyle, resolveStyle, elementKey: key, isStaticChildren },
      key,
    ) as ReactElement;
  }

  // No hover or focus here; `disabled` comes from the prop, which re-renders the element when it
  // changes.
  const staticStates: ElementStates = { hover: false, focus: false, disabled: rest.disabled === true };

  // Pressable knows the press state, so its style is a function and `active:` follows it. Other
  // types use pressed = false.
  const finalStyle =
    type === Pressable
      ? (state: PressableStateCallbackType) => resolvedStyleFor(resolveStyle, classStrRaw, userStyle, state.pressed, rest, undefined, staticStates)
      : resolvedStyleFor(resolveStyle, classStrRaw, userStyle, false, rest, undefined, staticStates);

  return makeElement(isStaticChildren, type, { ...rest, className: classNameProp, style: finalStyle }, key);
}

/**
 * `active:` needs Pressable's style function (`style={({pressed}) => ...}`), so for `type ===
 * Pressable` the style is built as a function. Other types are unaffected.
 */
export function createJsxFunctions(resolveStyle: ResolveStyleFn) {
  function jsx(type: unknown, props: Record<string, unknown> | null, key?: string): ReactElement {
    return processElement(resolveStyle, type, props, key, false);
  }

  function jsxs(type: unknown, props: Record<string, unknown> | null, key?: string): ReactElement {
    return processElement(resolveStyle, type, props, key, true);
  }

  return { jsx, jsxs };
}

/**
 * The jsxDEV used by jsx-dev-runtime.tsx and jsx-dev-runtime.web.tsx. It calls the platform's jsx
 * or jsxs, then adds _source and _self so React DevTools shows the original file and line.
 */
type JsxFn = (type: unknown, props: Record<string, unknown> | null, key?: string) => ReactElement;

export function createJsxDEV(jsx: JsxFn, jsxs: JsxFn) {
  return function jsxDEV(
    type: unknown,
    props: Record<string, unknown> | null,
    key?: string,
    isStaticChildren?: boolean,
    source?: { fileName: string; lineNumber: number; columnNumber: number },
    self?: unknown,
  ): ReactElement {
    const element = (isStaticChildren ? jsxs : jsx)(type, props, key);

    // React's dev runtime may freeze the element, and React 19 has no _source/_self; only patch
    // when the object can still be changed.
    if (source && element && typeof element === 'object' && Object.isExtensible(element)) {
      (element as any)._source = source;
      (element as any)._self = self;
    }

    return element;
  };
}
