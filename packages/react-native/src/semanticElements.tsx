import * as React from 'react';
import { Pressable, Text } from 'react-native';
import type { PressableProps, TextProps } from 'react-native';

/**
 * On Expo Web, react-native-web renders `<View>` and `<Text>` as `<div>` and `<span>`. An
 * `accessibilityRole`/`role` prop makes it render the real element instead: `button` -> `<button>`,
 * `header` with `aria-level` -> `<h1>`-`<h6>`, `paragraph` -> `<p>`. These components are just that
 * prop, preset. `className` works on them as usual.
 *
 * No `Div` (a `<View>` is already the generic container) and no `Input` (`<TextInput>` already
 * renders `<input>` or `<textarea>`).
 */

export type ButtonProps = PressableProps;

/**
 * A real `<button>` on Expo Web and an accessible button on native: a styleable `<Pressable
 * accessibilityRole="button">`, not React Native's own `Button`.
 */
// `ref` is `any`: the real type uses React Native's internal `ReactNativeElement`, which can't be
// named in this package's `.d.ts`.
export const Button = React.forwardRef<any, ButtonProps>(function Button(props, ref) {
  return <Pressable ref={ref} accessibilityRole="button" {...props} />;
});

export type ParagraphProps = TextProps;

// `paragraph` isn't in React Native's `Role` type, but react-native-web supports it.
const PARAGRAPH_ROLE = 'paragraph' as unknown as NonNullable<TextProps['role']>;

/** A real `<p>` on Expo Web — `<Text role="paragraph">`, nothing else changed. */
export const Paragraph = React.forwardRef<any, ParagraphProps>(function Paragraph(props, ref) {
  return <Text ref={ref} role={PARAGRAPH_ROLE} {...props} />;
});

export type HeadingProps = TextProps;

// `aria-level` only tells react-native-web which `<h1>`-`<h6>` to render (default 1). Native has no
// heading level. TextProps has no slot for it, so it's cast.
function makeHeading(level: 1 | 2 | 3 | 4 | 5 | 6) {
  const extra = { 'aria-level': level } as unknown as Partial<TextProps>;
  // `any` ref generic — see `Button`'s own comment for why.
  const Heading = React.forwardRef<any, HeadingProps>(function Heading(props, ref) {
    return <Text ref={ref} accessibilityRole="header" {...extra} {...props} />;
  });
  Heading.displayName = `H${level}`;
  return Heading;
}

/** A real `<h1>` on Expo Web — `<Text accessibilityRole="header">` + the web-only level hint, nothing else changed. */
export const H1 = makeHeading(1);
/** A real `<h2>` on Expo Web — see `H1`'s own doc comment. */
export const H2 = makeHeading(2);
/** A real `<h3>` on Expo Web — see `H1`'s own doc comment. */
export const H3 = makeHeading(3);
/** A real `<h4>` on Expo Web — see `H1`'s own doc comment. */
export const H4 = makeHeading(4);
/** A real `<h5>` on Expo Web — see `H1`'s own doc comment. */
export const H5 = makeHeading(5);
/** A real `<h6>` on Expo Web — see `H1`'s own doc comment. */
export const H6 = makeHeading(6);
