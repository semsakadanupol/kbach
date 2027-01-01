/**
 * The `className` handling behind jsx-runtime.tsx, for native only. Expo Web uses
 * jsxRuntimeCoreWeb.ts, where classes become real CSS that reacts to the page by itself.
 *
 *   stateVariants.ts     `hover:`, `disabled:`, `data-[...]:`: what reads the element's own props and state
 *   elementStyle.ts      the `style` an element gets
 *   reactiveElement.ts   elements that follow dark mode, the window or their own state
 */
import { Fragment } from 'react';
import type { ReactElement } from 'react';
import { jsx as reactJsx } from 'react/jsx-runtime';
import { styleFor, type ResolveStyleFn } from './elementStyle';
import { expandComposeClasses } from './jsEngine/compose';
import { expandVariantGroups } from './jsEngine/groups';
import { makeElement } from './makeElement';
import { isReactive, ReactiveElement } from './reactiveElement';
import { getTheme } from './theme';

export { Fragment };
export type { JSX } from 'react';
export type { ResolveStyleFn };

type Props = Record<string, unknown>;
type JsxFn = (type: unknown, props: Props | null, key?: string) => ReactElement;

/** `jsx` and `jsxs` for native: React's own, with each `className` turned into a `style`. */
export function createJsxFunctions(resolveStyle: ResolveStyleFn): { jsx: JsxFn; jsxs: JsxFn } {
  return {
    jsx: (type, props, key) => createElement(resolveStyle, type, props, key, false),
    jsxs: (type, props, key) => createElement(resolveStyle, type, props, key, true),
  };
}

function createElement(
  resolveStyle: ResolveStyleFn,
  type: unknown,
  props: Props | null,
  key: string | undefined,
  hasStaticChildren: boolean,
): ReactElement {
  if (type === null || typeof type === 'symbol' || !props) {
    return makeElement(hasStaticChildren, type, props ?? {}, key);
  }

  const { className: classNameProp, style: userStyle, ...hostProps } = props;
  // Not a plain string (undefined, or a function-valued className some third-party component might
  // use its own way): not ours to resolve.
  if (typeof classNameProp !== 'string') {
    return makeElement(hasStaticChildren, type, props, key);
  }

  // Flat classes first, so `isReactive` sees every variant (`active:(dark:bg-x)` must still update
  // on a theme toggle).
  const classes = flatClasses(classNameProp);

  if (isReactive(classes)) {
    const reactive = {
      hostType: type,
      hostKey: key,
      hostProps,
      hasStaticChildren,
      classNameProp,
      classes,
      userStyle,
      resolveStyle,
    };
    return reactJsx(ReactiveElement, reactive, key) as ReactElement;
  }

  const style = styleFor(type, {
    resolveStyle,
    classes,
    userStyle,
    props: hostProps,
    // No hover or focus here; `disabled` comes from the prop, which re-renders the element when it
    // changes.
    states: { hover: false, focus: false, disabled: hostProps.disabled === true },
  });
  // `type` can be a host component (View, Text, Pressable …) or your own component, and jsx() can't
  // tell which. So `className` is passed on next to the computed `style`: host components ignore
  // it, and your component gets it.
  return makeElement(hasStaticChildren, type, { ...hostProps, className: classNameProp, style }, key);
}

const MAX_CACHED = 500;
const flatCache = new Map<string, string>();
let flatCacheTheme: unknown = null;

/** The classes with groups and compose names expanded (cached per string, for the current theme). */
function flatClasses(classNameProp: string): string {
  const theme = getTheme();
  const hasGroup = classNameProp.includes(':(');
  if (!theme.compose && !hasGroup) return classNameProp;

  if (theme !== flatCacheTheme) {
    flatCache.clear();
    flatCacheTheme = theme;
  }
  const cached = flatCache.get(classNameProp);
  if (cached !== undefined) return cached;

  const ungrouped = hasGroup ? expandVariantGroups(classNameProp) : classNameProp;
  const flat = expandComposeClasses(ungrouped, theme.compose);
  if (flatCache.size >= MAX_CACHED) flatCache.clear();
  flatCache.set(classNameProp, flat);
  return flat;
}

/**
 * The jsxDEV used by jsx-dev-runtime.tsx and jsx-dev-runtime.web.tsx. It calls the platform's jsx
 * or jsxs, then adds _source and _self so React DevTools shows the original file and line.
 */
export function createJsxDEV(jsx: JsxFn, jsxs: JsxFn) {
  return function jsxDEV(
    type: unknown,
    props: Props | null,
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
