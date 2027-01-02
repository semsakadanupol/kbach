import type { ColorValue, StyleProp, TextStyle, ViewStyle } from 'react-native';
import type { IconName } from './paths';
import type { IconAnimation, IconTrigger } from './motion';
import type { IconVariant } from './drawing';

export type { IconName };

export type IconProps = {
  /** Which icon: see `iconNames`. */
  name: IconName;
  /** Kbach classes: `size-*` (or `w-*` and `h-*`) size it, `text-*` colors it. */
  className?: string;
  /** Its size and color come from `width`, `height` and `color`; the rest styles the icon's box. */
  style?: StyleProp<ViewStyle & Pick<TextStyle, 'color'>>;
  /** Width and height, over the style's. 24 when neither says. */
  size?: number;
  /** The icon's color, over the style's. Black when neither says. */
  color?: ColorValue;
  /** outline (the default), solid, or duotone (lines over a 20% tint). */
  variant?: IconVariant;
  /** Another look while the button, link or `group` around it is hovered, pressed or focused: `hover="solid"`. It grows out of this one. Expo Web only: on a phone, set `variant` from a Pressable's `pressed`. */
  hover?: IconVariant;
  /** Duotone's tint and sparkle's stars, as a color. The icon's own color when not given. */
  tone?: string;
  /** Fills an outline icon's shapes with a color ('currentColor' for its own). `variant="solid"` does it better: it cuts details out. */
  fill?: ColorValue;
  /** auto (each icon's own motion, and what `animate` alone means), draw, fill, pop, sparkle, spin, pulse, beat, bounce, shake, wiggle, float or ping. */
  animate?: IconAnimation | boolean;
  /** A new `name` or `variant` grows out of the old one: sun into moon, outline filling to solid. Over `duration`, about half a second when not given. */
  morph?: boolean;
  /** On a phone, always and in-view play when the icon appears; hover and group-hover don't play. On Expo Web, as in React. */
  trigger?: IconTrigger;
  /** Again and again (true), once (false), or this many times. draw, fill and pop play once; the rest loop. */
  repeat?: boolean | number;
  /** One round, in ms. */
  duration?: number;
  /** Before it starts, in ms. */
  delay?: number;
  /** What the icon means, for screen readers. Without one they skip it. */
  title?: string;
  testID?: string;
};

/** A style prop as one object (React Native's StyleSheet.flatten, without importing react-native). */
export function flattenStyle(style: unknown): Record<string, unknown> {
  if (!style || typeof style !== 'object') return {};
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flattenStyle));
  return style as Record<string, unknown>;
}

/** The animations that move the drawing's own parts; the rest move the whole icon. */
export const movesParts = (animate: string) => ['auto', 'draw', 'fill'].includes(animate);

/**
 * Whether a whole-icon animation runs on Animated's native driver: on Android and iOS. Not on the
 * web (react-native-web, as the docs' phone preview runs the phone build): there it has no native
 * driver, and the JS fallback plays a loop only once.
 */
export const usesNativeDriver = (os: string, animate: string) => os !== 'web' && !movesParts(animate);
