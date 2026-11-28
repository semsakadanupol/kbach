/**
 * `@kbach/react/loader` (2026-11-28): expands variant groups in a source file's strings, so the
 * flat classes reach the page (`className="hover:(a b)"` → `className="hover:a hover:b"`). For
 * bundlers with no Vite plugin: Next.js (Turbopack or webpack; `withKbach()` from
 * `@kbach/react/next` adds it). A webpack-style loader, which Turbopack runs too. The PostCSS
 * plugin still makes the CSS; it reads the groups itself.
 */
import { expandGroups } from './vite-plugin/wasmNode';
import { rewriteVariantGroups } from './vite-plugin/groups';

export default function kbachLoader(source: string): string {
  return rewriteVariantGroups(source, expandGroups) ?? source;
}
