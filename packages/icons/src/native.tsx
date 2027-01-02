import { createElement, useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Mask, Path, Rect } from 'react-native-svg';
import { ANIMATION_DEFAULTS, animationOf, effectOf, roundOf, type IconAnimation } from './motion';
import { boxMotion, originOf, Ping, Sparkles } from './nativeBoxMotion';
import { partMotion } from './nativePartMotion';
import { Moving, newClock, play, type Clock } from './nativeParts';
import { flattenStyle, movesParts, usesNativeDriver, type IconProps } from './nativeTypes';
import { ICON_STROKE, iconParts, ROOM, type IconNode } from './drawing';
import { iconPlan, reactName } from './plan';
import { useMorph } from './useMorph';

export type { IconName, IconProps } from './nativeTypes';
export { ICON_PATHS, iconNames, iconGroups } from './paths';
export { ICON_STROKE, ICON_VARIANTS } from './drawing';
export { SOLID_STROKE } from './solidPlan';
export { ICON_ANIMATIONS, ICON_TRIGGERS } from './motion';
export type { IconVariant } from './drawing';
export type { IconAnimation, IconTrigger, MotionOptions } from './motion';

const TAGS: Record<IconNode['tag'], ComponentType<Record<string, unknown>>> = {
  path: Path, g: G, mask: Mask, rect: Rect, clipPath: ClipPath as ComponentType<Record<string, unknown>>,
};

/** Off unless the phone asks for less motion; asks only for an icon that animates. */
function useReducedMotion(on: boolean) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (!on) return;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((v) => live && setReduced(v), () => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduced);
    return () => {
      live = false;
      sub?.remove?.();
    };
  }, [on]);
  return reduced;
}

/** How many rounds to play: the `repeat` prop, or the animation's own habit. */
function roundsOf(repeat: IconProps['repeat'], animate: IconAnimation): number {
  if (typeof repeat === 'number') return repeat;
  return (repeat ?? ANIMATION_DEFAULTS[animate].loop) ? Infinity : 1;
}

/** Plays an animation with Animated, which moves the whole icon. Returns a function that stops it. */
function playBox(time: Animated.Value, animate: IconAnimation, { duration, delay = 0, rounds }: { duration: number; delay?: number; rounds: number }): () => void {
  time.setValue(0);
  const round = Animated.timing(time, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: usesNativeDriver(Platform.OS, animate) });
  const all = rounds === 1 ? round : Animated.loop(round, { iterations: rounds === Infinity ? -1 : rounds });
  const animation = Animated.sequence([Animated.delay(delay), all]);
  animation.start();
  return () => animation.stop();
}

/**
 * One of Kbach's icons, drawn with react-native-svg (Android and iOS; Expo Web uses
 * native.web.tsx). `className` reaches it as `style`, through Kbach's runtime: `width` and
 * `height` size the svg, `color` colors it, and the rest styles its box.
 *
 *   <Icon name="home" className="size-6 text-ink" />
 *   <Icon name="heart" variant="solid" animate="beat" className="size-6 text-rose-6" />
 *
 * It doesn't move when the phone asks for less motion, nor for a `hover` or `group-hover` trigger,
 * which a touch screen never fires. A changed `animate` plays again; to replay the same one,
 * change the icon's `key`. An unknown name draws nothing.
 */
export function Icon(props: IconProps) {
  const { name, style, size, color, fill, title, testID, variant, tone, trigger, morph, repeat, duration, delay } = props;
  const animate = animationOf(props.animate);
  const id = 'kb' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const parts = iconParts(name);

  const reduced = useReducedMotion(!!animate || !!morph);
  const morphing = useMorph({ name, variant: variant ?? 'outline', tone }, { on: !!morph, id: id + 'm', duration, reduced });
  const waitsForHover = trigger === 'hover' || trigger === 'group-hover';
  const playing = parts && !reduced && !waitsForHover ? animate : undefined;

  // `auto`, `draw` and `fill` follow the clock, and the rest Animated's value
  const clockRef = useRef<Clock | null>(null);
  const clock = (clockRef.current ??= newClock());
  const timeRef = useRef<Animated.Value | null>(null);
  const time = (timeRef.current ??= new Animated.Value(0));
  const roundDuration = animate ? (duration ?? roundOf(animate, name, variant)) : 0;
  useEffect(() => {
    if (!playing) return;
    const options = { duration: roundDuration, delay, rounds: roundsOf(repeat, playing) };
    return movesParts(playing) ? play(clock, options) : playBox(time, playing, options);
  }, [playing, roundDuration, delay, repeat, time, clock]);

  if (!parts) return null;
  const { width: styleWidth, height: styleHeight, color: styleColor, ...boxStyle } = flattenStyle(style);
  const ink = (color ?? styleColor ?? '#000') as string;
  const width = (size ?? styleWidth ?? styleHeight ?? 24) as number;
  const height = (size ?? styleHeight ?? styleWidth ?? 24) as number;

  // ping and sparkle have views of their own, over the icon
  const effect = playing === 'ping' || playing === 'sparkle' ? undefined : effectOf(playing);
  const nodes = morphing ?? iconPlan(name, { id, variant, tone, explicitStroke: true, effect }) ?? [];
  const motionOf = playing && !morphing ? partMotion(name, variant, playing, parts.length) : () => undefined;

  const render = (node: IconNode, key: number): ReactNode => {
    const tag = TAGS[node.tag];
    const attributes: Record<string, unknown> = {};
    for (const [attribute, value] of Object.entries(node.attrs)) attributes[reactName(attribute)] = value;
    const children = node.children?.map(render);
    const propsAt = motionOf(node);
    if (!propsAt) return createElement(tag, { key, ...attributes }, children);
    return <Moving key={key} tag={tag} still={attributes} propsAt={propsAt} clock={clock}>{children}</Moving>;
  };
  const isDefinition = ({ tag }: IconNode) => tag === 'mask' || tag === 'clipPath';
  const definitions = nodes.filter(isDefinition);
  const shapes = nodes.filter((node) => !isDefinition(node));

  // auto's parts may move past the icon's box, where an Svg cuts them off. So its Svg is larger,
  // and placed so that the icon stays where it was.
  const room = effect === 'auto' ? ROOM : 0;
  const scale = 1 + room / 12;
  const placed = room ? { position: 'absolute' as const, left: (-width * room) / 24, top: (-height * room) / 24 } : undefined;

  const svg = (
    <Svg
      width={width * scale}
      height={height * scale}
      viewBox={`${0 - room} ${0 - room} ${24 + 2 * room} ${24 + 2 * room}`}
      fill={(fill ?? 'none') as string}
      color={ink}
      stroke={ink}
      strokeWidth={ICON_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={playing ? placed : boxStyle}
      accessible={!!title}
      accessibilityLabel={title}
      accessibilityRole={title ? 'image' : undefined}
      testID={testID}
    >
      {definitions.length > 0 && <Defs>{definitions.map(render)}</Defs>}
      {shapes.map(render)}
    </Svg>
  );
  if (!playing) return svg;

  return (
    <View style={[boxStyle, { width, height }]} pointerEvents="box-none">
      <Animated.View style={[{ width, height, transformOrigin: originOf(name, width, height) }, boxMotion(playing, time, width, height)]}>{svg}</Animated.View>
      {playing === 'ping' && <Ping time={time} name={name} paths={parts.map(({ d }) => d)} width={width} height={height} color={ink} />}
      {playing === 'sparkle' && <Sparkles time={time} name={name} width={width} height={height} color={tone ?? ink} />}
    </View>
  );
}
