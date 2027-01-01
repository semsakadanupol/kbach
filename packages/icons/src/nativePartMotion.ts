// `auto`, `draw` and `fill` on a phone: what each part of an icon does over a round.
// motion.ts has the same for the web.
import { Easing } from 'react-native';
import { ICON_LENGTHS } from './meta.generated';
import { DRAW_LINES, drawFrom, stepsOf, TIDE, WATER_CURVE, WATER_FROM, type IconAnimation } from './motion';
import { drawsWater } from './plan';
import { ICON_MOTIONS } from './motions';
import { between } from './nativeParts';
import { ALL } from './moves';
import { ownFrames, type OwnFrames } from './own';
import type { IconNode, IconVariant } from './drawing';
import { fillFront } from './fills';
import { WAVE_AHEAD } from './water';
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
    const { steps } = fillFront(name);
    return (node) => {
      if (node.role !== 'stroke') return frontMotion(node, (time) => levelWhileDrawn(time, steps));
      const part = node.index ?? 0;
      return lineMotion(lengthOf(part), drawFrom(part, partCount), linesEnd);
    };
  }

  if (animate === 'fill') {
    const { steps } = fillFront(name);
    // from its own look to the other one, and back
    const visited = (time: number) => visitAt(time, steps);
    const levelAt = variant === 'solid' ? (time: number) => 1 - visited(time) : visited;
    return (node) => frontMotion(node, levelAt);
  }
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

/** How far a front has come at `time` (0 to 1) of its way, a step at a time. */
function progress(time: number, steps: number): number {
  for (const [from, to, before, after] of stepsOf(steps)) {
    if (time < to) return before + (after - before) * waterEase(Math.max(0, time - from) / (to - from));
  }
  return 1;
}

/** `draw`: nothing until the lines are nearly done, then all the way. */
function levelWhileDrawn(time: number, steps: number): number {
  return time <= WATER_FROM ? 0 : progress((time - WATER_FROM) / (1 - WATER_FROM), steps);
}

/** `fill`: there (1), and back (0). */
function visitAt(time: number, steps: number): number {
  const [arrives, leaves] = TIDE;
  if (time < arrives) return progress(time / arrives, steps);
  if (time <= leaves) return 1;
  return 1 - progress((time - leaves) / (1 - leaves), steps);
}

/** The groups a front is made of: one goes with it, and the drawing inside is put back by as much. */
function frontMotion({ role, moves }: IconNode, levelAt: (time: number) => number): PropsAt | undefined {
  if (role === 'ahead') {
    // the paler edge in front: gone wherever the color rests
    return (time) => {
      const level = levelAt(time);
      return { opacity: WAVE_AHEAD * Math.min(1, 5 * level * (1 - level)) };
    };
  }
  return moves && ((time) => ({ transform: moves.at(levelAt(time), time) }));
}
