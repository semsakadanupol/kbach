/**
 * Values set at runtime, like a CSS custom property that also works on native. On Expo Web
 * `var(--x)` is real CSS. Native needs a JS value, so this store keeps the values and
 * `setDynamicToken` also writes the CSS property on the web, so one call updates both.
 *
 * One listener set for all tokens: any change re-renders every subscribed element, which then reads
 * the current values (see `substituteDynamicTokens` in jsxRuntimeCore.ts).
 */

const tokens = new Map<string, string>();
const listeners = new Set<() => void>();
// Goes up by one on every set or delete, for useSyncExternalStore to watch.
let version = 0;

function applyToDom(name: string, value: string): void {
  if (typeof document === 'undefined') return;
  document.documentElement.style.setProperty(`--${name}`, value);
}

function notify(): void {
  version++;
  for (const listener of listeners) listener();
}

/**
 * `name` is without the leading `--`.
 *
 * `notify()` re-renders subscribed elements right away. Call it from your root component's render
 * (once), not at module top level: Metro may run that in the middle of another component's render,
 * and React then warns "Cannot update a component while rendering a different component". See the
 * package's AGENTS.md, "Dynamic tokens".
 */
export function setDynamicToken(name: string, value: string): void {
  tokens.set(name, value);
  applyToDom(name, value);
  notify();
}

export function getDynamicToken(name: string): string | undefined {
  return tokens.get(name);
}

export function deleteDynamicToken(name: string): void {
  if (!tokens.delete(name)) return;
  if (typeof document !== 'undefined') document.documentElement.style.removeProperty(`--${name}`);
  notify();
}

export function subscribeDynamicTokens(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getDynamicTokensVersion(): number {
  return version;
}

/** Exported for tests only — resets every module-level field back to its as-if-just-imported state. */
export function _resetForTests(): void {
  tokens.clear();
  listeners.clear();
  version = 0;
}
