/**
 * @kbach/react/jsx-dev-runtime: the development JSX runtime. It reuses `jsx`/`jsxs`, then adds
 * `_source`/`_self` so React DevTools shows the original file and line.
 */

export { Fragment } from './jsx-runtime';
import { jsx, jsxs } from './jsx-runtime';
import type { ReactElement } from 'react';

export function jsxDEV(
  type: unknown,
  props: Record<string, unknown> | null,
  key?: string,
  isStaticChildren?: boolean,
  source?: { fileName: string; lineNumber: number; columnNumber: number },
  self?: unknown,
): ReactElement {
  const element = (isStaticChildren ? jsxs : jsx)(type, props, key);

  // React freezes the element (React 19 doesn't define _source/_self at all), so patch it only when
  // it can be.
  if (source && element && typeof element === 'object' && Object.isExtensible(element)) {
    (element as any)._source = source;
    (element as any)._self = self;
  }

  return element;
}
