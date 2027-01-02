import { createElement, type ReactNode, type SVGProps } from 'react';
import { brandPlan, type BrandName, type BrandNode, type BrandVariant } from './brands';
import { reactName } from './plan';

export { BRAND_ICONS, BRAND_VARIANTS, brandGroups, brandNames, brandSvg, brandTitle, hasBrandArt, isMonochrome, luminance } from './brands';
export type { BrandName, BrandNode, BrandVariant } from './brands';

export type BrandIconProps = Omit<SVGProps<SVGSVGElement>, 'name' | 'children' | 'ref'> & {
  name: BrandName;
  /** Width and height: a number is pixels. 1em when not given, as big as the text. A class wins over it. */
  size?: number | string;
  /** mono (the default, the text's color), brand (its own color) or badge (on a square of it). */
  variant?: BrandVariant;
  /** What it means to a screen reader ("Our YouTube channel"). Without it the logo is hidden from them. */
  title?: string;
  /**
   * The svg's id, and what its gradients' ids start with (`kb-<name>` when not given). Give one
   * where a page draws the same full-color logo twice and may hide the first: a gradient inside
   * a hidden svg paints nothing, in the svgs that point to it too.
   */
  id?: string;
};

/** A plan's nodes as React elements (React and Expo Web). */
export function brandElements(nodes: BrandNode[]): ReactNode[] {
  return nodes.map((node, k) => {
    const props: Record<string, unknown> = { key: k };
    for (const [name, value] of Object.entries(node.attrs)) props[reactName(name)] = value;
    return createElement(node.tag, props, node.children ? brandElements(node.children) : undefined);
  });
}

/**
 * A brand's logo as an inline `<svg>`, 1em and the text's color until classes say otherwise:
 *
 *   <BrandIcon name="youtube" variant="brand" className="size-6" />
 *
 * No hooks, so it works in server components. Each logo is its owner's trademark: see BRANDS.md.
 * An unknown name draws nothing.
 */
export function BrandIcon({ name, size = '1em', variant, title, id, ...rest }: BrandIconProps) {
  const nodes = brandPlan(name, variant, { id });
  if (!nodes) return null;
  return createElement(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'currentColor',
      focusable: 'false',
      ...(title ? { role: 'img' } : { 'aria-hidden': true }),
      id,
      ...rest,
    },
    title ? createElement('title', null, title) : null,
    ...brandElements(nodes),
  );
}
