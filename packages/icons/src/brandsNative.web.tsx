import { createElement } from 'react';
import { brandPlan } from './brands';
import type { BrandIconProps } from './brandsNativeTypes';
import { brandElements } from './brandsReact';
import { flattenStyle } from './nativeTypes';

export { BRAND_ICONS, BRAND_VARIANTS, brandGroups, brandNames, brandTitle, hasBrandArt, isMonochrome, luminance } from './brands';
export type { BrandName, BrandVariant } from './brands';
export type { BrandIconProps } from './brandsNativeTypes';

/**
 * A brand's logo on Expo Web: a plain `<svg>`, with no react-native-svg needed. Kbach's web
 * runtime hands it `dataSet.kb` like any element, so `size-*` and `text-*` are real CSS on it
 * (`[data-kb~="…"]` rules), over its 24 × 24 and `currentColor`.
 */
export function BrandIcon(props: BrandIconProps & { dataSet?: { kb?: string } }) {
  const { name, style, size, color, variant, title, testID, dataSet, id } = props;
  const nodes = brandPlan(name, variant, { id });
  if (!nodes) return null;
  const css = flattenStyle(style);
  if (color !== undefined) css.color = color;
  return createElement(
    'svg',
    {
      viewBox: '0 0 24 24',
      width: size ?? 24,
      height: size ?? 24,
      fill: 'currentColor',
      focusable: 'false',
      ...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true }),
      id,
      'data-kb': dataSet?.kb,
      'data-testid': testID,
      style: Object.keys(css).length ? css : undefined,
    },
    title ? createElement('title', null, title) : null,
    ...brandElements(nodes),
  );
}
