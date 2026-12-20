import type { ThemeConfig } from '../../react/src/theme';
import { withColorVariables } from '../../react/src/colorVariables';

/**
 * The theme the CDN script gives the engine: each `{ light, dark }` color becomes
 * `rgb(var(--kb-color-<name>))`.
 *
 * The script can't rewrite the page's class attributes the way `kb()` can (the page's own JS reads
 * them), so a mode-aware class has to work as written, through a variable that holds both sides.
 */
export function toCdnTheme(theme: ThemeConfig): ThemeConfig {
  return withColorVariables(theme);
}
