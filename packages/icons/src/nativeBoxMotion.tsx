// The animations that move a whole icon on a phone, with React Native's Animated. Each follows one
// value that goes from 0 to 1 over a round. motion.ts has the same for the web.
import { Animated } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { IconAnimation } from './motion';
import { ICON_STROKE } from './drawing';
import { middleOf, starPath, starsOf } from './whole';

type Time = Animated.Value | Animated.AnimatedInterpolation<number>;
type Curve = (time: number) => number;

/** Animated takes points, not functions: a curve as evenly spaced ones. */
function follow(time: Time, curve: Curve, { unit = '', steps = 24 } = {}) {
  const inputRange = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  const values = inputRange.map(curve);
  const value = time as Animated.Value;
  if (!unit) return value.interpolate({ inputRange, outputRange: values });
  return value.interpolate({ inputRange, outputRange: values.map((v) => v + unit) });
}

/** Straight lines from one [time, value] to the next. */
function keyframes(...frames: [time: number, value: number][]): Curve {
  return (time) => {
    for (let i = 1; i < frames.length; i++) {
      const [fromTime, from] = frames[i - 1];
      const [toTime, to] = frames[i];
      if (time <= toTime) return from + ((to - from) * (time - fromTime)) / (toTime - fromTime || 1);
    }
    return frames[frames.length - 1][1];
  };
}

const POP_IN = keyframes([0, 0], [0.6, 1], [1, 1]);
const POP_SCALE = keyframes([0, 0.4], [0.6, 1.12], [1, 1]);
const HEARTBEAT = keyframes([0, 1], [0.1, 1.22], [0.2, 1.04], [0.3, 1.14], [0.4, 1], [1, 1]);
const WIGGLE = keyframes([0, 0], [0.1, -14], [0.2, 12], [0.3, -9], [0.4, 6], [0.5, -2], [0.6, 0], [1, 0]);

const PING_FADE = keyframes([0, 0.6], [0.8, 0], [1, 0]);
const PING_GROW = keyframes([0, 1], [0.8, 1.8], [1, 1.8]);
const TWINKLE = keyframes([0, 0], [0.3, 1], [0.6, 0], [1, 0]);
const TWINKLE_TURN = keyframes([0, 0], [0.3, 45], [0.6, 90], [1, 90]);

/** Falls to its place in the first half, faster and faster. Goes back up in the second, slowing. */
const bounceHeight: Curve = (time) => (time < 0.5 ? 1 - (2 * time) ** 2 : 1 - (2 - 2 * time) ** 2);

/** What the box turns and grows about: the middle of what the icon draws. */
export function originOf(name: string, width: number, height: number): [x: number, y: number, z: number] {
  const [x, y] = middleOf(name);
  return [(x / 24) * width, (y / 24) * height, 0];
}

/** The style that moves the icon's box. */
export function boxMotion(animate: IconAnimation, time: Animated.Value, width: number, height: number): Record<string, unknown> {
  switch (animate) {
    case 'pop':
      return { opacity: follow(time, POP_IN), transform: [{ scale: follow(time, POP_SCALE) }] };
    case 'spin':
      return { transform: [{ rotate: follow(time, (u) => u * 360, { unit: 'deg', steps: 2 }) }] };
    case 'pulse':
      return { opacity: follow(time, (u) => 1 - 0.65 * Math.sin(Math.PI * u)) };
    case 'beat':
      return { transform: [{ scale: follow(time, HEARTBEAT) }] };
    case 'bounce':
      return { transform: [{ translateY: follow(time, (u) => -0.25 * height * bounceHeight(u)) }] };
    case 'shake': {
      const side = 0.1 * width;
      const shake = keyframes([0, 0], [0.1, -side], [0.2, side], [0.3, -side], [0.4, side], [0.5, 0], [1, 0]);
      return { transform: [{ translateX: follow(time, shake) }] };
    }
    case 'wiggle':
      return { transform: [{ rotate: follow(time, WIGGLE, { unit: 'deg' }) }] };
    case 'float':
      return { transform: [{ translateY: follow(time, (u) => -0.12 * height * Math.sin(Math.PI * u) ** 2) }] };
    case 'sparkle':
      return { transform: [{ scale: follow(time, (u) => 1 + 0.06 * Math.sin(Math.PI * u)) }] };
    default:
      return {};
  }
}

/** `ping`: a copy of the icon's lines that grows and fades. */
export function Ping({ time, name, paths, width, height, color }: { time: Animated.Value; name: string; paths: string[]; width: number; height: number; color: string }) {
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width,
        height,
        transformOrigin: originOf(name, width, height),
        opacity: follow(time, PING_FADE),
        transform: [{ scale: follow(time, PING_GROW) }],
      }}
    >
      <Svg width={width} height={height} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={ICON_STROKE} strokeLinecap="round" strokeLinejoin="round">
        {paths.map((d, i) => <Path key={i} d={d} />)}
      </Svg>
    </Animated.View>
  );
}

/** `sparkle`: stars that twinkle around the icon. */
export function Sparkles({ time, name, width, height, color }: { time: Animated.Value; name: string; width: number; height: number; color: string }) {
  return starsOf(name).map((star, i) => {
    const [x, y, radius] = star;
    const size = ((2 * radius) / 24) * width;
    // each a third of a round ahead of the one before, as the web's negative delays
    const ownTime = Animated.modulo(Animated.add(time, new Animated.Value(i / 3)), 1);
    return (
      <Animated.View
        key={i}
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: ((x - radius) / 24) * width,
          top: ((y - radius) / 24) * height,
          width: size,
          height: size,
          transform: [{ scale: follow(ownTime, TWINKLE) }, { rotate: follow(ownTime, TWINKLE_TURN, { unit: 'deg' }) }],
        }}
      >
        <Svg width={size} height={size} viewBox={`${x - radius} ${y - radius} ${2 * radius} ${2 * radius}`}>
          <Path d={starPath(star)} fill={color} />
        </Svg>
      </Animated.View>
    );
  });
}
