/**
 * @kbach/react/jsx-runtime: React's JSX runtime, with every element's `className` resolved through
 * `kb()`. Nothing re-renders on hover, dark mode or width: the CSS does that.
 */

import { jsx as _jsx, jsxs as _jsxs } from 'react/jsx-runtime';
import { Fragment } from 'react';
import type { ReactElement } from 'react';
import { kb } from './kb';

export { Fragment };
export type { JSX } from 'react';

function makeElement(
  isStaticChildren: boolean,
  type: unknown,
  props: Record<string, unknown>,
  key: string | undefined,
): ReactElement {
  return (isStaticChildren ? _jsxs : _jsx)(type as any, props as any, key) as ReactElement;
}

function processElement(
  type: unknown,
  rawProps: Record<string, unknown> | null,
  key: string | undefined,
  isStaticChildren: boolean,
): ReactElement {
  // Fragments/portals (symbol types) and null carry no interceptable props.
  if (type === null || typeof type === 'symbol' || !rawProps) {
    return makeElement(isStaticChildren, type, rawProps ?? {}, key);
  }

  const { className: classStrRaw, ...rest } = rawProps;

  // Only a string className is resolved; others pass through (react-router's NavLink takes a
  // function).
  if (typeof classStrRaw !== 'string') {
    return makeElement(isStaticChildren, type, rawProps, key);
  }

  return makeElement(isStaticChildren, type, { ...rest, className: kb(classStrRaw) }, key);
}

export function jsx(type: unknown, props: Record<string, unknown> | null, key?: string): ReactElement {
  return processElement(type, props, key, false);
}

export function jsxs(type: unknown, props: Record<string, unknown> | null, key?: string): ReactElement {
  return processElement(type, props, key, true);
}
