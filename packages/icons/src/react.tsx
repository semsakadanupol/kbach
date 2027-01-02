import { createElement, type SVGProps } from 'react';
import { DomIcon } from './dom';
import type { IconName } from './paths';
import type { IconAnimation, IconTrigger } from './motion';
import type { IconVariant } from './drawing';

export { ICON_PATHS, iconNames, iconGroups } from './paths';
export { ICON_STROKE, ICON_VARIANTS } from './drawing';
export { SOLID_STROKE } from './solidPlan';
export { iconSvg } from './svg';
export type { IconSvgOptions } from './svg';
export { ICON_ANIMATIONS, ICON_TRIGGERS } from './motion';
export { ICON_MOTION_CSS, iconMotionCss } from './motionCss';
export type { IconName } from './paths';
export type { IconVariant } from './drawing';
export type { IconAnimation, IconTrigger } from './motion';

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'name' | 'children' | 'ref' | 'strokeWidth'> & {
  /** Which icon: see `iconNames`. */
  name: IconName;
  /** Width and height: a number is pixels. 1em when not given, as big as the text. A class wins over it. */
  size?: number | string;
  /**
   * What the icon means, for screen readers, when nothing next to it says so (an icon-only button
   * can use its own `aria-label` instead). Without one the icon is hidden from them.
   */
  title?: string;
  /** outline (the default), solid, or duotone (lines over a 20% tint). */
  variant?: IconVariant;
  /** Another look while the button, link or `group` around it is hovered, pressed or focused: `hover="solid"`. It grows out of this one. */
  hover?: IconVariant;
  /** Duotone's tint and sparkle's stars, as a color. The icon's own color when not given. */
  tone?: string;
  /** auto (each icon's own motion, and what `animate` alone means), draw, fill, pop, sparkle, spin, pulse, beat, bounce, shake, wiggle, float or ping. */
  animate?: IconAnimation | boolean;
  /** A new `name` or `variant` grows out of the old one: sun into moon, outline filling to solid. Over `duration`, about half a second when not given. */
  morph?: boolean;
  /** When it plays: always (the default), hover (the icon, or the button, link or `group` around it), group-hover (any ancestor with `group`) or in-view. */
  trigger?: IconTrigger;
  /** Again and again (true), once (false), or this many times. draw, fill and pop play once; the rest loop. */
  repeat?: boolean | number;
  /** One round, in ms. */
  duration?: number;
  /** Before it starts, in ms. */
  delay?: number;
};

/**
 * One of Kbach's icons, as an inline `<svg>`: 1em square and `currentColor` until classes say
 * otherwise, so `<Icon name="home" className="size-5 text-ink" />` sizes and colors it. The set
 * has one line width (ICON_STROKE), so there's no prop for it.
 *
 *   <Icon name="heart" variant="solid" animate="beat" className="text-rose-6" />
 *   <Icon name="heart" hover="solid" size={24} color="crimson" />
 *   <Icon name="check-circle" animate="draw" trigger="in-view" />
 *   <Icon name={dark ? 'moon' : 'sun'} morph />
 *
 * A changed `animate` plays again; to replay the same one, change the icon's `key`. An unknown
 * name draws nothing.
 */
export function Icon({ name, size = '1em', title, variant, hover, tone, animate, trigger, morph, repeat, duration, delay, ...svg }: IconProps) {
  return createElement(DomIcon, {
    o: { name, title, variant, hover, tone, animate, trigger, morph, repeat, duration, delay },
    svg: { width: size, height: size, ...svg },
  });
}
