import { BASE_UTILITIES } from '@kbach/react/tools';

/**
 * One-edit typo fixes (delete, swap, replace, insert), as the engine's `suggest_correction` makes,
 * against the word list in generatedVocabulary.ts. `flexx` -> `flex`.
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
/** `extra`: more names, checked first (the project's `compose` names). Variants are kept. */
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
