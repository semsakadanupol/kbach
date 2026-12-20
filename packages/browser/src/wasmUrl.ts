const WASM_FILE = 'kbach_core_engine_bg.wasm';

// A CDN URL that ends at the package name, with or without a version: `/npm/@kbach/browser`,
// `/@kbach/browser@beta`.
const PACKAGE_ROOT_RE = /(\/@kbach\/browser)(@[^/]*)?\/?$/;

/**
 * Where to fetch the `.wasm` from:
 *
 * 1. `data-wasm` on the script tag, when set.
 * 2. A CDN URL ending at the package name: this exact version's `dist/` on the same CDN. A plain
 *    relative URL would point at `/npm/@kbach/kbach_core_engine_bg.wasm`, which doesn't exist, and
 *    the exact version keeps the `.wasm` and the running JS from the same release.
 * 3. Any other script URL: the file next to the script.
 * 4. No script src: next to the page.
 */
export function resolveWasmUrl(scriptSrc: string | undefined, dataWasm: string | undefined, baseURI: string, version: string): string {
  if (dataWasm) return new URL(dataWasm, baseURI).href;
  if (!scriptSrc) return new URL(WASM_FILE, baseURI).href;

  const src = new URL(scriptSrc, baseURI);
  if (PACKAGE_ROOT_RE.test(src.pathname)) {
    src.pathname = src.pathname.replace(PACKAGE_ROOT_RE, `$1@${version}/dist/${WASM_FILE}`);
    src.search = '';
    src.hash = '';
    return src.href;
  }
  return new URL(WASM_FILE, src).href;
}
