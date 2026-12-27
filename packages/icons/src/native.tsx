import { createElement, useEffect, useId, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, View } from 'react-native';
import Svg, { ClipPath, Defs, G, Mask, Path, Rect } from 'react-native-svg';
import { ICON_LENGTHS } from './meta.generated';
import { ANIMATION_DEFAULTS, DRAW_LINES, drawFrom, drawsWater, effectOf, roundOf, TIDE, WATER_CURVE, WATER_FROM, type IconAnimation } from './motion';
import { ICON_MOTIONS } from './motions';
import { Morph, type Look } from './morph';
import { ALL, ownFrames, type OwnFrames } from './own';
import { ICON_STROKE, iconParts, iconPlan, reactName, SPARKLES, sparklePath, ROOM, WATER_FLOW, WATER_RISE, WAVE_AHEAD, type IconNode } from './plan';
import { flattenStyle, usesNativeDriver, type IconProps } from './nativeTypes';

export type { IconName, IconProps } from './nativeTypes';
export { ICON_PATHS, iconNames, iconGroups } from './paths';
export { ICON_STROKE, ICON_VARIANTS, SOLID_STROKE } from './plan';
export { ICON_ANIMATIONS, ICON_TRIGGERS } from './motion';
export type { IconVariant } from './plan';
export type { IconAnimation, IconTrigger, MotionOptions } from './motion';

const AnimatedPath = Animated.createAnimatedComponent(Path as ComponentType<Record<string, unknown>>);
const AnimatedG = Animated.createAnimatedComponent(G as ComponentType<Record<string, unknown>>);
const TAGS: Record<IconNode['tag'], ComponentType<Record<string, unknown>>> = {
  path: Path, g: G, mask: Mask, rect: Rect, clipPath: ClipPath as ComponentType<Record<string, unknown>>,
};

type Value = Animated.AnimatedInterpolation<number | string>;

/** An animation's curve as interpolation points: `fn` from 0 to 1, sampled. */
function curve(t: Animated.Value | Animated.AnimatedInterpolation<number>, fn: (u: number) => number, unit = '', steps = 24): Value {
  const inputRange = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  const value = t as Animated.Value;
  if (unit) return value.interpolate({ inputRange, outputRange: inputRange.map((u) => fn(u) + unit) });
  return value.interpolate({ inputRange, outputRange: inputRange.map(fn) });
}

// keyframes, as on the web (motion.ts): straight lines between the stops
const stops = (points: [number, number][]) => (u: number) => {
  for (let i = 1; i < points.length; i++) {
    const [u1, v1] = points[i];
    const [u0, v0] = points[i - 1];
    if (u <= u1) return v0 + ((v1 - v0) * (u - u0)) / (u1 - u0 || 1);
  }
  return points[points.length - 1][1];
};
const drawEase = Easing.bezier(0.65, 0, 0.35, 1);
const waterEase = Easing.bezier(...WATER_CURVE);
const n4 = (v: number) => Math.round(v * 1e4) / 1e4 || 0;

/** `auto`: what a part's nodes get, from its recipe's frames (own.ts), the same numbers the web plays. */
function ownProps(t: Animated.Value, { times, matrix, opacity, dash }: OwnFrames, node: IconNode, length: number): Record<string, unknown> {
  const over = (outputRange: number[] | string[]) => t.interpolate({ inputRange: times, outputRange: outputRange as number[] });
  const lined = node.role === 'stroke' || node.role === 'cut';
  return {
    ...(matrix ? { transform: over(matrix.map((m) => `matrix(${m.map(n4).join(' ')})`)) } : {}),
    ...(opacity ? { opacity: over(opacity) } : {}),
    ...(dash && lined ? { strokeDasharray: [length, 3 * length], strokeDashoffset: over(dash.map((v) => v * length)) } : {}),
  };
}

/** `draw` and `fill`: how the water's groups move (motion.ts has the same for the web). */
function waterProps(t: Animated.Value, animate: 'draw' | 'fill', full: boolean, node: IconNode): Record<string, unknown> {
  const sign = node.role === 'unwater' ? -1 : 1;
  // how far the water is from where it rests, over the round
  const away = (u: number) => {
    if (animate === 'draw') return u <= WATER_FROM ? 1 : 1 - waterEase((u - WATER_FROM) / (1 - WATER_FROM));
    if (u < TIDE[0]) return waterEase(u / TIDE[0]);
    return u <= TIDE[1] ? 1 : 1 - waterEase((u - TIDE[1]) / (1 - TIDE[1]));
  };
  if (node.role === 'ahead') {
    return { opacity: curve(t, (u) => WAVE_AHEAD * Math.min(1, 5 * away(u) * (1 - away(u))), '', 40) };
  }
  const steps = Array.from({ length: 41 }, (_, k) => k / 40);
  const by = sign * (full ? WATER_RISE : -WATER_RISE);
  return { transform: t.interpolate({ inputRange: steps, outputRange: steps.map((u) => `translate(${n4(-sign * WATER_FLOW * u)} ${n4(by * away(u))})`) }) };
}

/** `morph`: the frame to draw instead of the icon while a change is under way. */
function useMorph(on: boolean, id: string, look: Look, wanted: number | undefined, reduced: boolean): IconNode[] | null {
  const [frame, setFrame] = useState<IconNode[] | null>(null);
  const run = useRef<{ morph: Morph; u: number; request: number } | null>(null);
  const { name, variant, tone } = look;
  // before the new icon is on screen, so it doesn't flash first
  useLayoutEffect(() => {
    if (!on) {
      if (run.current) cancelAnimationFrame(run.current.request);
      run.current = null;
      setFrame(null);
      return;
    }
    const now = (run.current ??= { morph: new Morph(id, { name, variant, tone }, true), u: 1, request: 0 });
    const moves = now.morph.change({ name, variant, tone }, now.u);
    if (!moves && now.u < 1) return;
    cancelAnimationFrame(now.request);
    now.u = 1;
    const duration = wanted ?? now.morph.duration;
    if (!moves || reduced || !(duration > 0)) return setFrame(null);
    let start: number | undefined;
    const step = (time: number) => {
      start ??= time;
      now.u = Math.min(1, (time - start) / duration);
      if (now.u >= 1) return setFrame(null);
      setFrame(now.morph.at(now.u));
      now.request = requestAnimationFrame(step);
    };
    now.u = 0;
    setFrame(now.morph.at(0));
    now.request = requestAnimationFrame(step);
  }, [on, name, variant, tone]);
  useEffect(() => () => {
    if (run.current) cancelAnimationFrame(run.current.request);
  }, []);
  return frame;
}

/** The whole icon's motion: a transform and an opacity for its box. */
function boxMotion(animate: IconAnimation, t: Animated.Value, w: number, h: number): Record<string, unknown> {
  switch (animate) {
    case 'pop':
      return { opacity: curve(t, stops([[0, 0], [0.6, 1], [1, 1]])), transform: [{ scale: curve(t, stops([[0, 0.4], [0.6, 1.12], [1, 1]])) }] };
    case 'spin':
      return { transform: [{ rotate: curve(t, (u) => u * 360, 'deg', 2) }] };
    case 'pulse':
      return { opacity: curve(t, (u) => 1 - 0.65 * Math.sin(Math.PI * u)) };
    case 'beat':
      return { transform: [{ scale: curve(t, stops([[0, 1], [0.1, 1.22], [0.2, 1.04], [0.3, 1.14], [0.4, 1], [1, 1]])) }] };
    case 'bounce':
      // down to its place in the first half, falling faster; back up in the second, slowing
      return { transform: [{ translateY: curve(t, (u) => -0.25 * h * (u < 0.5 ? 1 - (2 * u) ** 2 : 1 - (2 - 2 * u) ** 2)) }] };
    case 'shake':
      return { transform: [{ translateX: curve(t, stops([[0, 0], [0.1, -0.1 * w], [0.2, 0.1 * w], [0.3, -0.1 * w], [0.4, 0.1 * w], [0.5, 0], [1, 0]])) }] };
    case 'wiggle':
      return { transform: [{ rotate: curve(t, stops([[0, 0], [0.1, -14], [0.2, 12], [0.3, -9], [0.4, 6], [0.5, -2], [0.6, 0], [1, 0]]), 'deg') }] };
    case 'float':
      return { transform: [{ translateY: curve(t, (u) => -0.12 * h * Math.sin(Math.PI * u) ** 2) }] };
    case 'sparkle':
      return { transform: [{ scale: curve(t, (u) => 1 + 0.06 * Math.sin(Math.PI * u)) }] };
    default:
      return {};
  }
}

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

/**
 * One of Kbach's icons, drawn with react-native-svg (Android and iOS; Expo Web uses
 * native.web.tsx). `className` reaches it as `style`, through Kbach's runtime: `width` and
 * `height` size the svg, `color` colors it, and the rest styles its box.
 *
 *   <Icon name="home" className="size-6 text-ink" />
 *   <Icon name="heart" variant="solid" animate="beat" className="size-6 text-rose-6" />
 *
 * Animations use React Native's Animated: transforms on the native driver (on a phone, see
 * usesNativeDriver); `auto`, `draw` and `fill`, which move the drawing's own parts, on the JS one.
 * They don't play when the phone asks for less motion, nor for a `hover` or `group-hover` trigger,
 * which a touch screen never fires. A changed `animate` plays again; to replay the same one,
 * change the icon's `key`. An unknown name draws nothing.
 */
export function Icon(props: IconProps) {
  const { name, style, size, color, fill, title, testID, variant, tone, animate, trigger, morph, repeat, duration, delay } = props;
  const id = 'kb' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const driver = useRef<Animated.Value | null>(null);
  if (!driver.current) driver.current = new Animated.Value(0);
  const t = driver.current;
  const reduced = useReducedMotion(!!animate || !!morph);
  const changing = useMorph(!!morph, id + 'm', { name, variant: variant ?? 'outline', tone }, duration, reduced);
  const parts = iconParts(name);
  const plays = !!animate && !!parts && !reduced && trigger !== 'hover' && trigger !== 'group-hover';
  const total = animate ? (duration ?? roundOf(animate, name, variant)) : 0;

  useEffect(() => {
    if (!plays || !animate) return;
    const loops = repeat === true ? -1 : repeat === false ? 1 : typeof repeat === 'number' ? repeat : ANIMATION_DEFAULTS[animate].loop ? -1 : 1;
    t.setValue(0);
    const once = Animated.timing(t, { toValue: 1, duration: total, easing: Easing.linear, useNativeDriver: usesNativeDriver(Platform.OS, animate) });
    const run = Animated.sequence([Animated.delay(delay ?? 0), loops === 1 ? once : Animated.loop(once, { iterations: loops })]);
    run.start();
    return () => run.stop();
  }, [plays, animate, total, delay, repeat, t]);

  if (!parts) return null;
  const { width, height, color: styleColor, ...box } = flattenStyle(style);
  const ink = (color ?? styleColor ?? '#000') as string;
  const w = (size ?? width ?? height ?? 24) as number;
  const h = (size ?? height ?? width ?? 24) as number;
  // (ping and sparkle have views of their own below)
  const effect = plays && animate !== 'ping' && animate !== 'sparkle' ? effectOf(animate) : undefined;
  const nodes = changing ?? iconPlan(name, { id, variant, tone, explicitStroke: true, effect }) ?? [];

  // the animations that move parts: auto, draw and fill
  const lengths = (ICON_LENGTHS as Record<string, readonly number[]>)[name] ?? [];
  const water = animate === 'fill' || (animate === 'draw' && drawsWater(name, variant));
  const own = plays && animate === 'auto' ? ownFrames(name, ICON_MOTIONS[name]) : [];
  const moving = (node: IconNode): Record<string, unknown> => {
    if (!plays || changing || !node.role) return {};
    const part = node.role === 'all' ? ALL : (node.index ?? 0);
    if (animate === 'auto') {
      const frames = own.find((f) => f.part === part);
      return frames ? ownProps(t, frames, node, lengths[part] ?? 100) : {};
    }
    if (animate !== 'draw' && animate !== 'fill') return {};
    if (animate === 'draw' && node.role === 'stroke') {
      // each line runs from its start, a later part from further back; before the water, if there is any
      const length = lengths[part] ?? 100;
      return {
        strokeDasharray: [length, 3 * length],
        strokeDashoffset: t.interpolate({ inputRange: [0, water ? DRAW_LINES : 1], outputRange: [length * drawFrom(part, parts.length), 0], easing: drawEase, extrapolate: 'clamp' }),
      };
    }
    return ['water', 'unwater', 'ahead'].includes(node.role) ? waterProps(t, animate, animate === 'draw' || variant === 'solid', node) : {};
  };

  const render = (node: IconNode, k: number): ReactNode => {
    const p: Record<string, unknown> = { key: k };
    for (const [attr, value] of Object.entries(node.attrs)) p[reactName(attr)] = value;
    const animated = moving(node);
    const Tag = Object.keys(animated).length ? (node.tag === 'path' ? AnimatedPath : AnimatedG) : TAGS[node.tag];
    return createElement(Tag, { ...p, ...animated }, node.children?.map(render));
  };
  const isDef = (n: IconNode) => n.tag === 'mask' || n.tag === 'clipPath';
  const defs = nodes.filter(isDef);
  const drawn = nodes.filter((n) => !isDef(n));

  // auto's parts may move past the box, and an Svg cuts off what does: it's drawn larger, over the same spot
  const room = effect === 'auto' ? ROOM : 0;
  const spread = room ? { position: 'absolute' as const, left: (-w * room) / 24, top: (-h * room) / 24 } : undefined;
  const svg = (
    <Svg
      width={w * (1 + room / 12)}
      height={h * (1 + room / 12)}
      viewBox={room ? `${-room} ${-room} ${24 + 2 * room} ${24 + 2 * room}` : '0 0 24 24'}
      fill={(fill ?? 'none') as string}
      color={ink}
      stroke={ink}
      strokeWidth={ICON_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={plays ? spread : box}
      accessible={!!title}
      accessibilityLabel={title}
      accessibilityRole={title ? 'image' : undefined}
      testID={testID}
    >
      {defs.length ? <Defs>{defs.map(render)}</Defs> : null}
      {drawn.map(render)}
    </Svg>
  );
  if (!plays || !animate) return svg;

  // the effects: a copy that grows and fades (ping), stars that twinkle around it (sparkle)
  const overlays: ReactNode[] = [];
  if (animate === 'ping') {
    overlays.push(
      <Animated.View
        key="ping"
        pointerEvents="none"
        style={{
          position: 'absolute', left: 0, top: 0, width: w, height: h,
          opacity: curve(t, stops([[0, 0.6], [0.8, 0], [1, 0]])),
          transform: [{ scale: curve(t, stops([[0, 1], [0.8, 1.8], [1, 1.8]])) }],
        }}
      >
        <Svg width={w} height={h} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={ICON_STROKE} strokeLinecap="round" strokeLinejoin="round">
          {parts.map((part, k) => <Path key={k} d={part.d} />)}
        </Svg>
      </Animated.View>,
    );
  } else if (animate === 'sparkle') {
    SPARKLES.forEach((star, k) => {
      const [x, y, r] = star;
      const side = ((2 * r) / 24) * w;
      // each star a third of a round ahead of the one before, as the web's negative delays
      const u = Animated.modulo(Animated.add(t, new Animated.Value(k / 3)), 1);
      overlays.push(
        <Animated.View
          key={'star' + k}
          pointerEvents="none"
          style={{
            position: 'absolute', left: ((x - r) / 24) * w, top: ((y - r) / 24) * h, width: side, height: side,
            transform: [{ scale: curve(u, stops([[0, 0], [0.3, 1], [0.6, 0], [1, 0]])) }, { rotate: curve(u, stops([[0, 0], [0.3, 45], [0.6, 90], [1, 90]]), 'deg') }],
          }}
        >
          <Svg width={side} height={side} viewBox={`${x - r} ${y - r} ${2 * r} ${2 * r}`}>
            <Path d={sparklePath(star)} fill={tone ?? ink} />
          </Svg>
        </Animated.View>,
      );
    });
  }

  return (
    <View style={[box, { width: w, height: h }]} pointerEvents="box-none">
      <Animated.View style={[{ width: w, height: h }, boxMotion(animate, t, w, h)]}>{svg}</Animated.View>
      {overlays}
    </View>
  );
}

