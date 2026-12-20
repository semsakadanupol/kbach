/**
 * @kbach/react-native/jsx-runtime for native (the Kotlin/JNI TurboModule).
 *
 * A replacement for react/jsx-runtime that turns `className` into `style`, since View and Text have
 * no `className`. It supports layout, color, spacing, border, typography, `dark:`, `active:`
 * (Pressable only), `sm:` to `2xl:` (against the live window width) and the state variants in
 * jsxRuntimeCore.ts. Other variants (group-, peer-, has-[...], container queries …) parse but never
 * apply: native has no selectors.
 *
 * The logic is in jsxRuntimeCore.ts; this file passes in nativeBridge.ts's `resolveStyle`. The web
 * has a separate file, picked by the "browser" export condition in package.json. Metro's `.web.js`
 * suffix doesn't apply to a package's "exports" map. One file with a Platform.OS check would also
 * bundle the `TurboModuleRegistry` call into the web build, where it crashes.
 */
import { createJsxFunctions } from './jsxRuntimeCore';
import { resolveStyle } from './nativeBridge';

export { Fragment } from './jsxRuntimeCore';
export type { JSX } from './jsxRuntimeCore';

export const { jsx, jsxs } = createJsxFunctions(resolveStyle);
