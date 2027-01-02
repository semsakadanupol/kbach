import { createElement } from 'react';
import { DomIcon } from './dom';
import { flattenStyle, type IconProps } from './nativeTypes';

export type { IconName, IconProps } from './nativeTypes';
export { ICON_PATHS, iconNames, iconGroups } from './paths';
export { ICON_STROKE, ICON_VARIANTS } from './drawing';
export { SOLID_STROKE } from './solidPlan';
export { ICON_ANIMATIONS, ICON_TRIGGERS } from './motion';
export type { IconVariant } from './drawing';
export type { IconAnimation, IconTrigger, MotionOptions } from './motion';

/**
 * One of Kbach's icons on Expo Web: a plain `<svg>` (dom.tsx, as React's), with no
 * react-native-svg needed. Kbach's web runtime hands it `dataSet.kb` like any element, so
 * `size-*` and `text-*` are real CSS on it (`[data-kb~="…"]` rules), over its 24 × 24 and
 * `currentColor`. A `color` prop becomes the svg's CSS color, so solid fills follow it too.
 */
export function Icon(props: IconProps & { dataSet?: { kb?: string } }) {
  const { name, style, size, color, fill, title, testID, dataSet, variant, hover, tone, animate, trigger, morph, repeat, duration, delay } = props;
  const css = flattenStyle(style);
  if (color !== undefined) css.color = color;
  return createElement(DomIcon, {
    o: { name, title, variant, hover, tone, animate, trigger, morph, repeat, duration, delay },
    svg: {
      width: size ?? 24,
      height: size ?? 24,
      ...(fill !== undefined ? { fill } : {}),
      'data-kb': dataSet?.kb,
      'data-testid': testID,
      ...(title ? { 'aria-label': title } : {}),
      style: Object.keys(css).length ? css : undefined,
    },
  });
}
