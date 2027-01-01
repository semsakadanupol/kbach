/**
 * Elements whose style can change between renders of their parent: `dark:`, breakpoints,
 * `var(--x)`, a mode-aware color, `hover:`, `focus:` or a percentage size.
 *
 * `jsx()` is a plain function and can't use hooks, so on its own it reads dark mode and the width
 * once. Those elements are wrapped in `ReactiveElement` instead. It subscribes to what they depend
 * on, and re-renders with a new `style` on the same host element, without a remount, like any other
 * style prop change.
 */
import { useCallback, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactElement } from 'react';
import { useWindowDimensions } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { getGlobalDarkMode, subscribeGlobalDarkMode } from './darkModeStore';
import { getDynamicTokensVersion, subscribeDynamicTokens } from './dynamicTokens';
import { styleFor, usesDynamicTokens, type ResolveStyleFn } from './elementStyle';
import { classStringUsesModeAwareColor } from './jsEngine/resolvers/color';
import { mayUsePercentSize, percentSizesIn } from './layoutCalc';
import { makeElement } from './makeElement';
import { usesFocus, usesHover, type Props } from './stateVariants';
import { getTheme } from './theme';

// `(^|\s|:)` so a chained variant ("sm:dark:") is found too.
const DARK_RE = /(^|\s|:)dark:/;
// `min-[...]:` and `max-[...]:`, any width.
const ARBITRARY_WIDTH_RE = /(^|\s|:)(min|max)-\[[^\]]*\]:/;
// Every variant's name, to look up in the theme's screens. `not-`, `min-` and `max-` come off first.
const VARIANT_NAME_RE = /(?:^|\s|:)(?:not-)?(?:min-|max-)?([\w-]+)(?=:)/g;

/**
 * Whether the classes depend on something that changes by itself.
 *
 * A mode-aware color (`bg-surface`, a `{ light, dark }` theme color) doesn't show in the text, only
 * in the theme. Without that check, a theme toggle updates only the screen that re-renders; other
 * mounted screens keep the old color.
 */
export function isReactive(classes: string): boolean {
  return (
    DARK_RE.test(classes) ||
    usesWidth(classes) ||
    usesHover(classes) ||
    usesFocus(classes) ||
    usesDynamicTokens(classes) ||
    mayUsePercentSize(classes) ||
    classStringUsesModeAwareColor(classes, getTheme())
  );
}

/**
 * Whether the classes depend on the window's width, so the element must follow it: a phone turned,
 * a foldable opened, a split screen. The names come from the theme (`md:`, `max-md:`, `not-md:`,
 * your own `tablet:`), the same ones resolveStyle.ts reads.
 */
function usesWidth(classes: string): boolean {
  if (!classes.includes(':')) return false;
  if (ARBITRARY_WIDTH_RE.test(classes)) return true;
  const { screens } = getTheme();
  for (const [, name] of classes.matchAll(VARIANT_NAME_RE)) {
    if (Object.prototype.hasOwnProperty.call(screens, name)) return true;
  }
  return false;
}

export interface ReactiveProps {
  /** The element to draw: its type and key, and its props without `className` and `style`. */
  hostType: unknown;
  hostKey: string | undefined;
  hostProps: Props;
  hasStaticChildren: boolean;
  /** The `className` prop as written, put back on the outgoing props. */
  classNameProp: string;
  /** The same with groups and compose names expanded: what everything here reads. */
  classes: string;
  userStyle: unknown;
  resolveStyle: ResolveStyleFn;
}

/** The hooks are always called, whatever the classes use, so their list never changes. */
export function ReactiveElement(reactive: ReactiveProps): ReactElement {
  const { hostType, hostKey, hostProps, hasStaticChildren, classNameProp, classes, userStyle, resolveStyle } = reactive;
  useSyncExternalStore(subscribeGlobalDarkMode, getGlobalDarkMode);
  useSyncExternalStore(subscribeDynamicTokens, getDynamicTokensVersion);
  const percent = usePercentSizes(classes, hostProps);
  const hover = useFlag();
  const focus = useFlag();

  const handlers: Props = { ...percent.handlers };
  // `onHoverIn`/`onHoverOut` fire with a pointer (mouse, trackpad), never on touch only. Other host
  // types ignore them.
  if (usesHover(classes)) {
    handlers.onHoverIn = alsoCall(hover.turnOn, hostProps.onHoverIn);
    handlers.onHoverOut = alsoCall(hover.turnOff, hostProps.onHoverOut);
  }
  if (usesFocus(classes)) {
    handlers.onFocus = alsoCall(focus.turnOn, hostProps.onFocus);
    handlers.onBlur = alsoCall(focus.turnOff, hostProps.onBlur);
  }

  const style = styleFor(hostType, {
    resolveStyle,
    classes,
    userStyle,
    props: hostProps,
    states: { hover: hover.isOn, focus: focus.isOn, disabled: hostProps.disabled === true },
    sizes: percent.sizes,
  });
  const props = { ...hostProps, ...handlers, className: classNameProp, style };
  return makeElement(hasStaticChildren, hostType, props, hostKey);
}

/** Runs `own`, then the caller's own handler, when there's one. */
function alsoCall<Event>(own: (event: Event) => void, callers: unknown) {
  return (event: Event) => {
    own(event);
    (callers as ((event: Event) => void) | undefined)?.(event);
  };
}

function useFlag() {
  const [isOn, setIsOn] = useState(false);
  return { isOn, turnOn: () => setIsOn(true), turnOff: () => setIsOn(false) };
}

/**
 * Percentage sizes (`w-[calc(...%...)]`, and min/max/clamp with a `%`; see layoutCalc.ts) depend on
 * the element's layout. The first render uses '100%' to get an `onLayout`, which gives the
 * parent's size, and the next render uses the real number.
 */
function usePercentSizes(classes: string, hostProps: Props) {
  const [parentSize, setParentSize] = useState<{ width: number; height: number } | null>(null);

  // When the window size changes (rotation, split screen), measure at '100%' again. Done during
  // render, not in an effect, so the old size isn't shown for one more frame.
  const windowSize = useWindowDimensions();
  const lastWindowSize = useRef(windowSize);
  if (lastWindowSize.current.width !== windowSize.width || lastWindowSize.current.height !== windowSize.height) {
    lastWindowSize.current = windowSize;
    if (parentSize !== null) setParentSize(null);
  }

  // Only the first onLayout after a reset measures the parent. Later ones are caused by applying
  // the computed size; using them would shrink the width every frame (390 → 342 → 294 …). So a
  // parent that resizes without a window change isn't followed.
  const measure = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setParentSize((measured) => measured ?? { width, height });
  }, []);

  const expressions = percentSizesIn(classes);
  if (expressions.length === 0) return {};
  const sizes: Record<string, number | string> = {};
  for (const { property, resolve } of expressions) {
    sizes[property] = parentSize ? resolve(parentSize[property]) : '100%';
  }
  return { sizes, handlers: { onLayout: hostProps.onLayout ? alsoCall(measure, hostProps.onLayout) : measure } };
}
