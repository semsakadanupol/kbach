import { useSyncExternalStore } from 'react';
import { getDynamicToken, subscribeDynamicTokens } from './dynamicTokens';

/**
 * Reads a dynamic token's current value and re-renders when tokens change. Use it when you need the
 * value itself (an Animated value, a calculation); `var(--name)` in a `className` already updates
 * on its own.
 */
export function useDynamicToken(name: string): string | undefined {
  const read = () => getDynamicToken(name);
  // The same function for server rendering, where React throws without one.
  return useSyncExternalStore(subscribeDynamicTokens, read, read);
}
