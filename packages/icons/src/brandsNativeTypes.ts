import type { ColorValue, StyleProp, TextStyle, ViewStyle } from 'react-native';
import type { BrandName, BrandVariant } from './brands';

export type BrandIconProps = {
  /** Which brand: see `brandNames`. */
  name: BrandName;
  /** Kbach classes: `size-*` (or `w-*` and `h-*`) size it, `text-*` colors the mono look. */
  className?: string;
  /** Its size and color come from `width`, `height` and `color`; the rest styles the logo's box. */
  style?: StyleProp<ViewStyle & Pick<TextStyle, 'color'>>;
  /** Width and height, over the style's. 24 when neither says. */
  size?: number;
  /** The mono look's color (and a black brand's), over the style's. Black when neither says. */
  color?: ColorValue;
  /** mono (the default), brand (its own color) or badge (on a square of it). */
  variant?: BrandVariant;
  /** What it means, for screen readers ("Our YouTube channel"). Without one they skip it. */
  title?: string;
  testID?: string;
  /**
   * What the full-color logo's gradients' ids start with (`kb-<name>` when not given). Matters
   * on Expo Web, where a page that draws the same logo twice and hides the first loses the
   * gradients of both; on a phone each logo's ids are its own anyway.
   */
  id?: string;
};
