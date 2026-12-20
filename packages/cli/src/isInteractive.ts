/**
 * @clack/prompts crashes (`ERR_TTY_INIT_FAILED`) when there's no terminal: in CI, or with piped
 * input or output. Check this before every question and fall back to the default.
 */
export function isInteractive(): boolean {
  return Boolean(process.stdin.isTTY) && Boolean(process.stdout.isTTY);
}
