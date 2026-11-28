import { BASE_UTILITIES } from '@kbach/react/tools';

/**
 * Same Norvig-style edit-distance-1 approach `resolve_style.rs`'s own
 * `suggest_correction` uses on the Rust side (delete / transpose /
 * replace / insert over a fixed alphabet, checking which single-edit
 * variant lands in the dictionary) — just run against this package's
 * scraped vocabulary (`generatedVocabulary.ts`) instead of the engine's
 * real `resolve_utility` dictionary, since that's not exposed over WASM.
 * Catches a real typo (`flexx`, `p-r4`); does NOT catch a wrong-
 * CONVENTION mistake like Tailwind's `bg-blue-500` instead of Kbach's
 * `bg-blue-6` — that's a different edit distance entirely, same
 * limitation the real engine's own corrector has.
 */
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789-_[]().,%/#:';

const KNOWN = new Set(BASE_UTILITIES);

function editDistance1Candidates(word: string): Set<string> {
  const candidates = new Set<string>();
  // Delete
  for (let i = 0; i < word.length; i++) {
    candidates.add(word.slice(0, i) + word.slice(i + 1));
  }
  // Transpose adjacent
  for (let i = 0; i < word.length - 1; i++) {
    candidates.add(word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2));
  }
  // Replace
  for (let i = 0; i < word.length; i++) {
    for (const ch of ALPHABET) {
      candidates.add(word.slice(0, i) + ch + word.slice(i + 1));
    }
  }
  // Insert
  for (let i = 0; i <= word.length; i++) {
    for (const ch of ALPHABET) {
      candidates.add(word.slice(0, i) + ch + word.slice(i));
    }
  }
  return candidates;
}

/** Returns a single best-guess correction for `token` found in the known vocabulary, or null. */
/**
 * `extra`: more names to suggest, checked first (a project's `compose` names, 2026-11-29:
 * `btn-primry` -> `btn-primary`). A typo in a variant-prefixed token keeps its variants.
 */
export function suggestCorrection(token: string, extra: Iterable<string> = []): string | null {
  if (KNOWN.has(token)) return null; // Not actually unknown.
  const own = new Set(extra);
  if (own.size > 0) {
    const cut = token.lastIndexOf(':') + 1;
    const [variants, base] = [token.slice(0, cut), token.slice(cut)];
    for (const candidate of editDistance1Candidates(base)) {
      if (own.has(candidate)) return variants + candidate;
    }
  }
  for (const candidate of editDistance1Candidates(token)) {
    if (KNOWN.has(candidate)) return candidate;
  }
  return null;
}
