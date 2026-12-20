import { initSync, generate_css_attr as wasmGenerateCssAttr } from './wasmGlue.generated';
import { KBACH_CORE_ENGINE_WASM_BASE64 } from './wasmBinary.generated';
import { getThemeJson } from './theme';
import { injectRule } from './cssInjector.web';

/**
 * The web version of nativeBridge.ts. The "browser" export condition in package.json points web
 * builds at dist/*.web.js, so the same imports get this file.
 *
 * The "node" condition points at the same files: Expo Router's server rendering resolves with only
 * 'node', and would otherwise get the native build. On this platform "node" always means the web
 * rendered on the server.
 *
 * On the web, classes become real CSS from `generate_css_attr`, so every variant works (`hover:`,
 * `focus:`, `group-hover:`, `has-[...]`, container queries …), and `dark:`, breakpoints and
 * `active:` are evaluated by the browser. react-native-web doesn't pass `className` to the page but
 * does pass `dataSet`, so elements get `dataSet={{ kb: ... }}` and the rules use `[data-kb~="..."]`
 * selectors (see `css::SelectorMode` in core-engine).
 *
 * The wasm-bindgen glue comes from `./wasmGlue.generated`, a trimmed copy without the unused async
 * `init()`: its `import.meta.url` fails to parse in Expo Router's server bundle. The .wasm is
 * embedded as base64 (wasmBinary.generated.ts) for the same kind of bundler reason.
 *
 * It starts itself with `initSync(...)` when the module loads; apps call nothing.
 */
interface GenerateCssResult {
  className: string;
  rules: { rule: string; order: number }[];
}

function base64ToBytes(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

initSync({ module: base64ToBytes(KBACH_CORE_ENGINE_WASM_BASE64) });

// Cached like nativeBridge.ts's resolveStyle(): on the web every styled element calls this on every
// render. Cleared whole past RESOLVE_CLASS_NAME_CACHE_MAX.
const RESOLVE_CLASS_NAME_CACHE_MAX = 500;
const resolveClassNameCache = new Map<string, string>();
// getThemeJson() returns the same string until setTheme() changes it, so comparing references is
// enough.
let cachedForThemeJson: string | null = null;

/**
 * Resolves `classString` to CSS with the WASM engine, adds the rules to a shared `<style
 * data-kbach-rn>` tag (in cascade order; see cssInjector.web.ts), and returns the string for
 * `dataSet={{ kb: ... }}`. Use the returned value, not the input: mode-aware colors (`bg-surface`)
 * expand into a light and dark pair, and the rules target that.
 */
export function resolveClassName(classString: string): string {
  const themeJson = getThemeJson();
  if (themeJson !== cachedForThemeJson) {
    resolveClassNameCache.clear();
    cachedForThemeJson = themeJson;
  }

  const cached = resolveClassNameCache.get(classString);
  if (cached !== undefined) return cached;

  const json = wasmGenerateCssAttr(classString, themeJson);
  const { className, rules } = JSON.parse(json) as GenerateCssResult;
  for (const { rule, order } of rules) {
    injectRule(rule, order);
  }
  if (resolveClassNameCache.size >= RESOLVE_CLASS_NAME_CACHE_MAX) resolveClassNameCache.clear();
  resolveClassNameCache.set(classString, className);
  return className;
}
