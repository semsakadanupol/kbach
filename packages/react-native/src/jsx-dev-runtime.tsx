/**
 * @kbach/react-native/jsx-dev-runtime for native. Metro calls jsxDEV in development builds. The web
 * has its own file; see jsx-runtime.tsx for why.
 */
import { createJsxDEV } from './jsxRuntimeCore';
import { jsx, jsxs } from './jsx-runtime';

export { Fragment } from './jsx-runtime';

export const jsxDEV = createJsxDEV(jsx, jsxs);
