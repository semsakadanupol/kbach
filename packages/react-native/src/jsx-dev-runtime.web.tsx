/** @kbach/react-native/jsx-dev-runtime for Expo Web. See jsx-runtime.web.tsx. */
import { createJsxDEV } from './jsxRuntimeCore';
import { jsx, jsxs } from './jsx-runtime.web';

export { Fragment } from './jsx-runtime.web';

export const jsxDEV = createJsxDEV(jsx, jsxs);
