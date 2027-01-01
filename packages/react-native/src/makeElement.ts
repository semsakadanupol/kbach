import type { ReactElement } from 'react';
import { jsx, jsxs } from 'react/jsx-runtime';

/** React's own `jsx`, or `jsxs` for children written out in the JSX, which need no keys. */
export function makeElement(
  hasStaticChildren: boolean,
  type: unknown,
  props: Record<string, unknown>,
  key: string | undefined,
): ReactElement {
  return (hasStaticChildren ? jsxs : jsx)(type as any, props as any, key) as ReactElement;
}
