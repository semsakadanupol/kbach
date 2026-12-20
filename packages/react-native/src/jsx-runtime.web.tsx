/**
 * @kbach/react-native/jsx-runtime for Expo Web. Metro picks this file through the "browser" export
 * condition in package.json (see jsx-runtime.tsx).
 *
 * Uses jsxRuntimeCoreWeb.ts: on the web, classes become real CSS and a `dataSet`, not a `style`
 * object. nativeBridge.web.ts loads the WASM when it loads, so resolveClassName() works right away.
 */
import { createJsxFunctionsWeb } from './jsxRuntimeCoreWeb';
import { resolveClassName } from './nativeBridge.web';

export { Fragment } from './jsxRuntimeCoreWeb';
export type { JSX } from './jsxRuntimeCoreWeb';

export const { jsx, jsxs } = createJsxFunctionsWeb(resolveClassName);
