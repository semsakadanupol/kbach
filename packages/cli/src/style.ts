/**
 * Terminal colors, a copy of @kbach/react's terminalWarn.ts: the CLI runs in projects that don't
 * have @kbach/react. Keep the two the same.
 */
const useColor = !!process.stdout?.isTTY && !process.env.NO_COLOR;
const paint = (code: string, s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);

export const green = (s: string) => paint('32', s);
export const red = (s: string) => paint('31', s);
export const yellow = (s: string) => paint('33', s);
export const blue = (s: string) => paint('34', s);
export const gray = (s: string) => paint('90', s);
export const bold = (s: string) => paint('1', s);

/** `→ [Kbach]` — the shared opener every top-level message starts with. */
export function kbachTag(): string {
  return `${green('→')} ${bold(green('[Kbach]'))}`;
}
