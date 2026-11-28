/* tslint:disable */
/* eslint-disable */

/**
 * Serializes `theme::DEFAULT_COLORS` (Phase 16) to a flat JSON object —
 * consumed at build time (not runtime; see that const's own doc comment)
 * by `scripts/generate-palette.mjs` via the Node-target build of this
 * same `#[wasm_bindgen]` export, which is what makes this usable without
 * an async init step. `BTreeMap` (alphabetical key order) rather than
 * `DEFAULT_COLORS`'s own family-grouped order — fine for a generated
 * file nobody hand-edits, and deterministic across regenerations either way.
 */
export function default_colors_json(): string;

/**
 * `class_string` with its variant groups expanded (`hover:(a b)` →
 * `hover:a hover:b`, groups.rs), nothing resolved: for the tools that put
 * the flat classes into source or the page itself (the Vite plugin's
 * transform, the Next.js loader, the CDN script). Unchanged when it has no
 * group.
 */
export function expand_groups(class_string: string): string;

export function generate_css(class_string: string, theme_json: string): string;

export function generate_css_attr(class_string: string, theme_json: string): string;

/**
 * WASM counterpart to the Android JNI bridge's `resolveStyle` — resolves
 * `class_string` to a flat, RN-`StyleSheet`-shaped JSON style object
 * instead of CSS rule text, for @kbach/react-native's Expo Web /
 * react-native-web fallback path (see packages/react-native/src/webBridge.ts).
 * react-native-web's `View`/`Text` accept an RN-style `style` OBJECT (which
 * react-native-web itself converts to real DOM CSS internally) — the same
 * shape the JNI bridge already produces for real native, NOT the CSS-text
 * shape `generate_css` above produces for plain DOM `@kbach/react`.
 * Delegates to the exact same `resolve_style::resolve_style_json` the JNI
 * bridge calls — zero duplicated resolution logic between the two
 * style-object FFI entry points, only the argument marshaling differs.
 */
export function resolve_style_json(class_string: string, theme_json: string, color_scheme: string, pressed: boolean, width: number): string;

/**
 * "Did you mean …?" for a class that resolves to nothing: a Tailwind CSS
 * shade mapped to Kbach's (`bg-blue-500` → `bg-blue-6`), else a one-edit
 * typo fix. Empty string when there's no suggestion, or the class already
 * resolves. See suggest.rs. Used by the Vite/PostCSS plugin's
 * unknown-class warning and kbach-vscode's quick fix.
 */
export function suggest_class(token: string, theme_json: string): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly default_colors_json: () => [number, number];
    readonly expand_groups: (a: number, b: number) => [number, number];
    readonly generate_css: (a: number, b: number, c: number, d: number) => [number, number];
    readonly generate_css_attr: (a: number, b: number, c: number, d: number) => [number, number];
    readonly resolve_style_json: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly suggest_class: (a: number, b: number, c: number, d: number) => [number, number];
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
