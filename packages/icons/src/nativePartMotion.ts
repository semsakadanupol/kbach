// `auto`, `draw` and `fill` on a phone: what each part of an icon does over a round.
// motion.ts has the same for the web.
import { Easing } from 'react-native';
import { ICON_LENGTHS } from './meta.generated';
import { DRAW_LINES, drawFrom, TIDE, WATER_CURVE, WATER_FROM, type IconAnimation } from './motion';
import { drawsWater } from './plan';
import { ICON_MOTIONS } from './motions';
import { between } from './nativeParts';
import { ALL } from './moves';
import { ownFrames, type OwnFrames } from './own';
import type { IconNode, IconVariant } from './drawing';
import { WATER_FLOW, WATER_RISE, WAVE_AHEAD } from './water';
import type { IconName } from './paths';

/** A part's props at a moment of the round, from 0 to 1. */
export type PropsAt = (time: number) => Record<string, unknown>;

const SOME_LENGTH = 100;
const drawEase = Easing.bezier(0.65, 0, 0.35, 1);
const waterEase = Easing.bezier(...WATER_CURVE);

/** How each node of an icon moves. The function it returns gives undefined for a node that stays still. */
export function partMotion(name: IconName, variant: IconVariant | undefined, animate: IconAnimation, partCount: number): (node: IconNode) => PropsAt | undefined {
  const lengths = (ICON_LENGTHS as Record<string, readonly number[]>)[name] ?? [];
  const lengthOf = (part: number) => lengths[part] ?? SOME_LENGTH;

  if (animate === 'auto') {
    const recipe = ownFrames(name, ICON_MOTIONS[name]);
    return (node) => {
      if (!node.role) return undefined;
      const part = node.role === 'all' ? ALL : (node.index ?? 0);
      const frames = recipe.find((f) => f.part === part);
      return frames && ownMotion(frames, node, lengthOf(part));
    };
  }

  if (animate === 'draw') {
    // with water to come, the lines are done before it rises
    const linesEnd = drawsWater(name, variant) ? DRAW_LINES : 1;
    return (node) => {
      if (node.role !== 'stroke') return waterMotion(node, distanceBeforeRising, true);
      const part = node.index ?? 0;
      return lineMotion(lengthOf(part), drawFrom(part, partCount), linesEnd);
    };
  }

  if (animate === 'fill') return (node) => waterMotion(node, distanceOverTide, variant === 'solid');
  return () => undefined;
}

/** `auto`: the icon's own recipe (own.ts), with the same numbers the web plays. */
function ownMotion({ times, matrix, opacity, dash }: OwnFrames, node: IconNode, length: number): PropsAt {
  const isLine = node.role === 'stroke' || node.role === 'cut';
  // the frames of each of the matrix's six numbers
  const matrixNumbers = matrix && [0, 1, 2, 3, 4, 5].map((k) => matrix.map((m) => m[k]));

  return (time) => {
    const valueOf = between(times, time);
    const props: Record<string, unknown> = {};
    if (matrixNumbers) props.transform = matrixNumbers.map(valueOf);
    if (opacity) props.opacity = valueOf(opacity);
    if (dash && isLine) Object.assign(props, dashed(length, valueOf(dash) * length));
    return props;
  };
}

/** `draw`: a line runs from its start to its end. `from` is how far back it begins, in lengths. */
function lineMotion(length: number, from: number, end: number): PropsAt {
  const start = length * from;
  return (time) => dashed(length, start * (1 - drawEase(Math.min(1, time / end))));
}

/** One dash as long as the line, pushed back by `offset`: at 0 the whole line shows. */
function dashed(length: number, offset: number): Record<string, unknown> {
  return { strokeDasharray: [length, 3 * length], strokeDashoffset: offset };
}

/** `draw`'s water: it waits below the icon (1), then rises to its place (0). */
function distanceBeforeRising(time: number): number {
  if (time <= WATER_FROM) return 1;
  return 1 - waterEase((time - WATER_FROM) / (1 - WATER_FROM));
}

/** `fill`'s water: from its place (0) to the other side (1), and back. */
function distanceOverTide(time: number): number {
  const [arrives, leaves] = TIDE;
  if (time < arrives) return waterEase(time / arrives);
  if (time <= leaves) return 1;
  return 1 - waterEase((time - leaves) / (1 - leaves));
}

/** The groups the water is made of. `isFull` is whether the icon is full of it at rest. */
function waterMotion({ role }: IconNode, distanceAt: (time: number) => number, isFull: boolean): PropsAt | undefined {
  if (role === 'ahead') {
    // the pale wave in front: gone wherever the water rests
    return (time) => {
      const distance = distanceAt(time);
      return { opacity: WAVE_AHEAD * Math.min(1, 5 * distance * (1 - distance)) };
    };
  }
  if (role !== 'water' && role !== 'unwater') return undefined;

  // The water's edge moves and the drawing inside it moves back by as much, so it stays in place.
  const direction = role === 'unwater' ? -1 : 1;
  const height = direction * (isFull ? WATER_RISE : -WATER_RISE);
  return (time) => ({ transform: [1, 0, 0, 1, -direction * WATER_FLOW * time, height * distanceAt(time)] });
}
