import { effectOf, type IconAnimation, type IconTrigger, type MotionOptions } from './motion';
import { motionData, motionVars, roleAttrs } from './motionCss';
import { ICON_STROKE, iconParts, type IconNode, type IconVariant } from './drawing';
import { iconPlan } from './plan';
import { nodesText, svgFile } from './svgText';

export type IconSvgOptions = MotionOptions & {
  variant?: IconVariant;
  /** duotone's tint */
  tone?: string;
  /** width and height, 24 when not given */
  size?: number;
  /** what currentColor is in the file: the lines' and fills' color. Black (a viewer's default) when not given */
  color?: string;
  /** a <title>, read out where the file is shown as an image */
  title?: string;
  /**
   * Marks the drawing for an animation, for an svg pasted into a page. It moves only where the
   * page has the CSS: ICON_MOTION_CSS, and for `auto` iconMotionCss(name) too.
   */
  animate?: IconAnimation;
  /** When it plays. (`in-view` needs a script, so it isn't here.) */
  trigger?: Exclude<IconTrigger, 'in-view'>;
};

/** The nodes with the classes, styles and lengths the animation's CSS goes by, as `<Icon>` draws them. */
function marked(nodes: IconNode[], animate: IconAnimation, count: number): IconNode[] {
  return nodes.map((node) => {
    const { class: name, style, pathLength } = roleAttrs(node, animate, count);
    const attrs = { ...node.attrs, ...(name && { class: name }), ...(style && { style: styleText(style) }), ...(pathLength && { pathLength }) };
    return { ...node, attrs, children: node.children && marked(node.children, animate, count) };
  });
}

const styleText = (style: Record<string, string>) => Object.entries(style).map(([k, v]) => `${k}:${v}`).join(';');

/**
 * One icon as the text of an `.svg` file, for anything that wants a file or a string: a download,
 * an <img>, a design tool. Undefined for a name the set lacks. Its masks' ids start with
 * `kb-<name>-<variant>`, so two different icons pasted into one page don't clash.
 */
export function iconSvg(name: string, o: IconSvgOptions = {}): string | undefined {
  const variant = o.variant ?? 'outline';
  const { animate, trigger } = o;
  const nodes = iconPlan(name, { id: `kb-${name}-${variant}-`, variant, tone: o.tone, effect: effectOf(animate) });
  if (!nodes) return undefined;
  const root = { fill: 'none', stroke: 'currentColor', 'stroke-width': ICON_STROKE, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  if (!animate) return svgFile(root, nodesText(nodes), o);
  const motion = {
    'data-kb-animate': animate,
    'data-kb-trigger': trigger === 'always' ? undefined : trigger,
    ...motionData(animate, name, variant, o),
    style: styleText(motionVars(o, animate, name)) || undefined,
  };
  return svgFile({ ...root, ...motion }, nodesText(marked(nodes, animate, iconParts(name)?.length ?? 1)), o);
}
