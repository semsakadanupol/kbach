import { COLOR_PREFIXES } from '@kbach/react/tools';
import { formatColor, type RgbaColor } from './colorValue';
import { splitRespectingBrackets } from './scanTokens';

/**
 * Whether `token` is an arbitrary color (`bg-[#ff0000]`) rather than a palette name (`bg-blue-6`).
 * Only arbitrary colors get the color picker: picking a color for a palette name would replace the
 * name with a hex. A palette name still shows its swatch on hover.
 */
export function isArbitraryColorToken(token: string): boolean {
  const segments = splitRespectingBrackets(token);
  const base = segments[segments.length - 1]!;
  return COLOR_PREFIXES.some((p) => base.startsWith(`${p}-[`) && base.endsWith(']'));
}

/**
 * The class for a color picked in VS Code's picker: `bg-[#fff]` + red -> `bg-[#ff0000]`, keeping
 * the variants and the utility. Its length can differ from the original's. Null when `token` isn't
 * a color utility.
 */
export function buildColorReplacement(token: string, color: RgbaColor): string | null {
  const segments = splitRespectingBrackets(token);
  const base = segments[segments.length - 1]!;
  const modifiers = segments.slice(0, -1);

  const prefix = COLOR_PREFIXES.find((p) => base.startsWith(`${p}-`));
  if (!prefix) return null;

  const newBase = `${prefix}-[${formatColor(color)}]`;
  return [...modifiers, newBase].join(':');
}
