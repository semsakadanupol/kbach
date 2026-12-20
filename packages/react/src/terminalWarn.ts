/**
 * Terminal colors for Kbach's warnings from the Vite and PostCSS plugins, in one place so both look
 * the same. Plain ANSI codes. Off when stdout isn't a color terminal (CI, a log file) or `NO_COLOR`
 * is set.
 *
 * Styled after Vite's banner. Gray is "bright black", not "dim", and nothing is yellow: both are
 * hard to read on light terminals.
 */
const useColor = !!process.stdout?.isTTY && !process.env.NO_COLOR;
const paint = (code: string, s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);

export const green = (s: string) => paint('32', s);
export const blue = (s: string) => paint('34', s);
const white = (s: string) => paint('97', s); // only used by highlight() below
export const gray = (s: string) => paint('90', s);
export const bold = (s: string) => paint('1', s);
export const highlight = (s: string) => bold(white(s));

/** `→ [Kbach]` — the shared opener every terminal-facing Kbach warning starts with. */
export function kbachTag(): string {
  return `${green('→')} ${bold(green('[Kbach]'))}`;
}
