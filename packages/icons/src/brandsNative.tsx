import { createElement, type ComponentType, type ReactNode } from 'react';
import * as RNSvg from 'react-native-svg';
import { brandPlan, type BrandNode } from './brands';
import type { BrandIconProps } from './brandsNativeTypes';
import { flattenStyle } from './nativeTypes';
import { reactName } from './plan';

export { BRAND_ICONS, BRAND_VARIANTS, brandGroups, brandNames, brandTitle, hasBrandArt, isMonochrome, luminance } from './brands';
export type { BrandName, BrandVariant } from './brands';
export type { BrandIconProps } from './brandsNativeTypes';

const Svg = RNSvg.default;
// by its exports' own names, so a name this react-native-svg lacks is undefined, not an error
const parts: Record<string, ComponentType<Record<string, unknown>> | undefined> = Object.fromEntries(Object.entries(RNSvg));
/** react-native-svg's component for an SVG tag: linearGradient → LinearGradient, feFlood → FeFlood. */
const part = (tag: string) => parts[tag[0]!.toUpperCase() + tag.slice(1)];
// an older react-native-svg has no filters: the logos then draw without their blur
const FILTERS = !!parts.Filter;

/** A node's attributes as the props react-native-svg takes. */
function propsFor(attrs: BrandNode['attrs']): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  for (const [attr, value] of Object.entries(attrs)) {
    if (attr === 'filter' && !FILTERS) continue;
    // it reads a gradient's `.5` as 0, and `0.5` right
    props[reactName(attr)] = attr === 'offset' ? String(value).replace(/^\./, '0.') : value;
  }
  return props;
}

/**
 * A brand's logo, drawn with react-native-svg (Android and iOS; Expo Web uses
 * brandsNative.web.tsx). `className` reaches it as `style`, through Kbach's runtime: `width` and
 * `height` size it, `color` colors the mono look, and the rest styles its box.
 *
 *   <BrandIcon name="instagram" variant="badge" className="size-8" />
 *
 * Each logo is its owner's trademark: see BRANDS.md. An unknown name draws nothing.
 */
export function BrandIcon({ name, style, size, color, variant, title, testID, id }: BrandIconProps) {
  const nodes = brandPlan(name, variant, { id });
  if (!nodes) return null;
  const { width, height, color: styleColor, ...box } = flattenStyle(style);
  const ink = (color ?? styleColor ?? '#000') as string;
  const render = (node: BrandNode, k: number): ReactNode => {
    const Part = part(node.tag);
    if (!Part) return null;
    return createElement(Part, { key: k, ...propsFor(node.attrs) }, node.children?.map(render));
  };
  return (
    <Svg
      width={(size ?? width ?? height ?? 24) as number}
      height={(size ?? height ?? width ?? 24) as number}
      viewBox="0 0 24 24"
      fill={ink}
      color={ink}
      style={box}
      accessible={!!title}
      accessibilityLabel={title}
      accessibilityRole={title ? 'image' : undefined}
      testID={testID}
    >
      {nodes.map(render)}
    </Svg>
  );
}
