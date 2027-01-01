import type { KbachConfig } from '../../react/src/config';
import { startKbachCdn, type KbachCdnApi } from './runtime';
import { resolveWasmUrl } from './wasmUrl';

/**
 * The CDN script, `dist/kbach.js`, for a page with no bundler:
 *
 *   <script>window.kbachConfig = { extend: { colors: { brand: '#ff6b35' } } }</script>
 *   <script src="https://cdn.jsdelivr.net/npm/kbach-browser"></script>
 *
 * The `.wasm` is found from the script tag: see `resolveWasmUrl`.
 */
declare global {
  interface Window {
    kbachConfig?: KbachConfig;
    Kbach?: KbachCdnApi;
  }
}

// Replaced at build time with package.json's version (tsup.config.ts `define`).
declare const __KBACH_BROWSER_VERSION__: string;

const script = document.currentScript as HTMLScriptElement | null;
const wasmUrl = resolveWasmUrl(
  script?.src || undefined,
  script?.dataset.wasm,
  document.baseURI,
  __KBACH_BROWSER_VERSION__,
);

window.Kbach = startKbachCdn({ document, wasmUrl, config: window.kbachConfig });
