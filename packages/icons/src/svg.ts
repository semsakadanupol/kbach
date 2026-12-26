import { ICON_STROKE, iconPlan, type IconVariant } from './plan';
import { nodesText, svgFile } from './svgText';

export type IconSvgOptions = {
  variant?: IconVariant;
  /** duotone's tint */
  tone?: string;
  /** width and height, 24 when not given */
  size?: number;
  /** what currentColor is in the file: the lines' and fills' color. Black (a viewer's default) when not given */
  color?: string;
  /** a <title>, read out where the file is shown as an image */
  title?: string;
};

/**
 * One icon as the text of an `.svg` file, for anything that wants a file or a string: a download,
 * an <img>, a design tool. Undefined for a name the set lacks. Its masks' ids start with
 * `kb-<name>-<variant>`, so two different icons pasted into one page don't clash.
 */
export function iconSvg(name: string, o: IconSvgOptions = {}): string | undefined {
  const variant = o.variant ?? 'outline';
  const nodes = iconPlan(name, { id: `kb-${name}-${variant}-`, variant, tone: o.tone });
  if (!nodes) return undefined;
  const root = { fill: 'none', stroke: 'currentColor', 'stroke-width': ICON_STROKE, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  return svgFile(root, nodesText(nodes), o);
}
