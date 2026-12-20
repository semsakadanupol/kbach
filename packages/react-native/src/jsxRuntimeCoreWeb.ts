/**
 * The `className` handling for Expo Web (jsx-runtime.web.tsx, jsx-dev-runtime.web.tsx). Classes
 * become injected CSS and a `dataSet` prop, and the browser applies every variant itself (see
 * nativeBridge.web.ts). `createJsxDEV` from jsxRuntimeCore.ts is reused.
 *
 * No Pressable case: CSS `:active` works on every element.
 */
import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { Fragment } from 'react';
import type { ReactElement } from 'react';

export { Fragment };
export type { JSX } from 'react';

export type ResolveClassNameFn = (classString: string) => string;

function makeElement(
  isStaticChildren: boolean,
  type: unknown,
  props: Record<string, unknown>,
  key: string | undefined,
): ReactElement {
  return (isStaticChildren ? _jsxs : _jsx)(type as any, props as any, key) as ReactElement;
}

function processElement(
  resolveClassName: ResolveClassNameFn,
  type: unknown,
  rawProps: Record<string, unknown> | null,
  key: string | undefined,
  isStaticChildren: boolean,
): ReactElement {
  if (type === null || typeof type === 'symbol' || !rawProps) {
    return makeElement(isStaticChildren, type, rawProps ?? {}, key);
  }

  const { className: classStrRaw, dataSet: userDataSet, ...rest } = rawProps;

  // Not a plain string (undefined, or a function-valued className some
  // third-party component might use its own way) — not ours to resolve.
  if (typeof classStrRaw !== 'string') {
    return makeElement(isStaticChildren, type, rawProps, key);
  }

  const resolved = resolveClassName(classStrRaw);
  const dataSet = { ...(userDataSet as Record<string, unknown> | undefined), kb: resolved };

  // `className` is passed on next to `dataSet`: host components only read dataSet.kb, and your own
  // component gets `className`.
  return makeElement(isStaticChildren, type, { ...rest, className: classStrRaw, dataSet }, key);
}

export function createJsxFunctionsWeb(resolveClassName: ResolveClassNameFn) {
  function jsx(type: unknown, props: Record<string, unknown> | null, key?: string): ReactElement {
    return processElement(resolveClassName, type, props, key, false);
  }

  function jsxs(type: unknown, props: Record<string, unknown> | null, key?: string): ReactElement {
    return processElement(resolveClassName, type, props, key, true);
  }

  return { jsx, jsxs };
}
