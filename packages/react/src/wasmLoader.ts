import init, { expand_groups as wasmExpandGroups, generate_css as wasmGenerateCss } from '@kbach/core-engine';

let readyPromise: Promise<void> | null = null;
let ready = false;

/** Loads the engine. Call it once at startup and await it; later calls return the same promise. */
export function initKbach(): Promise<void> {
  return initKbachFrom(undefined);
}

/**
 * `initKbach()` with the `.wasm`'s location. Not exported from index.ts: @kbach/browser uses it,
 * since a classic script has no `import.meta.url` to find the file from. `undefined` is the default
 * lookup. Shares the same promise.
 */
export function initKbachFrom(wasmSource: string | URL | undefined): Promise<void> {
  if (!readyPromise) {
    readyPromise = (wasmSource === undefined ? init() : init({ module_or_path: wasmSource })).then(() => {
      ready = true;
    });
  }
  return readyPromise;
}

export function isKbachReady(): boolean {
  return ready;
}

/**
 * A class string with its variant groups expanded (`hover:(a b)` → `hover:a hover:b`), nothing
 * resolved. Not exported; @kbach/browser uses it to rewrite a grouped `class` attribute. Needs the
 * engine loaded.
 */
export function expandGroups(classString: string): string {
  if (!ready) throw new Error('[Kbach] expandGroups() was called before initKbach() resolved.');
  return wasmExpandGroups(classString);
}

/**
 * The engine's `generate_css`. Throws a clear error when called before `initKbach()` has finished.
 */
export function generateCss(classString: string, themeJson: string): string {
  if (!ready) {
    throw new Error(
      '[Kbach] generateCss() was called before initKbach() resolved. ' +
        'Call `await initKbach()` once at startup (e.g. before rendering your app) ' +
        'before using kb().',
    );
  }
  return wasmGenerateCss(classString, themeJson);
}
