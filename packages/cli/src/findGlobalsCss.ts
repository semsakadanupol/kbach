import { findFirstExisting } from './fsFind';

/** Where a Next.js project keeps its global stylesheet, for `init` and `doctor`. */
export const GLOBALS_CSS_CANDIDATES = [
  'app/globals.css',
  'src/app/globals.css',
  'styles/globals.css',
  'src/styles/globals.css',
];

export function findGlobalsCssFile(root: string): string | null {
  return findFirstExisting(root, GLOBALS_CSS_CANDIDATES);
}
