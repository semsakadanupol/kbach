import { parsePath, sample } from './geometry';
import { ALL, TRACKS, type Move, type Recipe, type Spot, type Track } from './moves';
import { ICON_PATHS, type IconName } from './paths';

/**
 * Works a recipe (motions.ts) out into frames, which the web writes as CSS keyframes (motionCss.ts)
 * and a phone steps through (nativePartMotion.ts). Both play the same numbers.
 */

/** One target's frames: the times, and at each the matrix, opacity and dash that hold there. */
export type OwnFrames = {
  part: number;
  /** What its first move turns about: the web's transform-origin. */
  about: Spot;
  times: number[];
  /** [a, b, c, d, e, f], as SVG's matrix(): for a phone, which goes from one to the next number by number. */
  matrix?: number[][];
  /**
   * The same as CSS functions, about `about`: for a browser. Between two matrices it has to work
   * the angle out, and past half a turn Firefox goes back the long way round.
   */
  transform?: string[];
  opacity?: number[];
  dash?: number[];
};

/** Rounded for CSS, never -0. */
export const r3 = (value: number) => Math.round(value * 1000) / 1000 || 0;

const radians = (degrees: number) => (degrees * Math.PI) / 180;
const easeInOut = (u: number) => (1 - Math.cos(Math.PI * u)) / 2;

/** What a track says at `time`. `rest` when the move has no such track. */
function valueAt(track: Track | undefined, time: number, rest: number, steady?: boolean): number {
  if (!track) return rest;
  if (time <= track[0][0]) return track[0][1];
  for (let i = 1; i < track.length; i++) {
    const [fromTime, from] = track[i - 1];
    const [toTime, to] = track[i];
    if (time > toTime) continue;
    const u = (time - fromTime) / (toTime - fromTime || 1);
    return from + (to - from) * (steady ? u : easeInOut(u));
  }
  return track[track.length - 1][1];
}

type TrackName = (typeof TRACKS)[number];

/** `m` after `n`, both [a, b, c, d, e, f]. */
const multiply = (m: number[], n: number[]) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** A move at one moment, as a matrix. */
function matrixAt(move: Move, [cx, cy]: Spot, time: number): number[] {
  const at = (name: TrackName, rest: number) => valueAt(move[name], time, rest, move.steady);
  const angle = radians(at('turn', 0));
  const lean = Math.tan(radians(at('lean', 0)));
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [
    [1, 0, 0, 1, cx + at('x', 0), cy + at('y', 0)],
    [cos, sin, -sin, cos, 0, 0],
    [1, 0, -lean, 1, 0, 0],
    [at('sx', 1), 0, 0, at('sy', 1), 0, 0],
    [1, 0, 0, 1, -cx, -cy],
  ].reduce(multiply);
}

/**
 * The same as CSS functions, for an element that turns about `origin`. The same functions at every
 * moment, so a browser can go from one to the next.
 */
function functionsAt(move: Move, about: Spot, origin: Spot, time: number): string {
  const at = (name: TrackName, rest: number) => r3(valueAt(move[name], time, rest, move.steady));
  const [dx, dy] = [about[0] - origin[0], about[1] - origin[1]];
  const elsewhere = dx !== 0 || dy !== 0;

  const functions: string[] = [];
  if (elsewhere || move.x || move.y) functions.push(`translate(${r3(dx + at('x', 0))}px,${r3(dy + at('y', 0))}px)`);
  if (move.turn) functions.push(`rotate(${at('turn', 0)}deg)`);
  if (move.lean) functions.push(`skewX(${-at('lean', 0)}deg)`);
  if (move.sx || move.sy) functions.push(`scale(${at('sx', 1)},${at('sy', 1)})`);
  if (elsewhere) functions.push(`translate(${r3(-dx)}px,${r3(-dy)}px)`);
  return functions.join(' ');
}

/** The middle of a part, or of the box for ALL. */
function middleOf(name: string, part: number): Spot {
  if (part === ALL) return [12, 12];
  const d = (ICON_PATHS as Record<string, string>)[name].split(/(?=M)/)[part];
  const points = parsePath(d).flatMap((subpath) => sample(subpath, 12));
  const middle = (axis: 0 | 1) => {
    const values = points.map((point) => point[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  return [middle(0), middle(1)];
}

/** Frames this close together, besides a move's own stops, look smooth with straight lines between them. */
const FRAMES = 48;

/** The moments to work out: the moves' own stops, and `FRAMES` more up to the last of them. */
function timesFor(moves: Move[]): number[] {
  const stops = moves.flatMap((move) => TRACKS.flatMap((name) => (move[name] ?? []).map(([time]) => time)));
  const last = Math.max(...stops);
  // a part that goes round more than once gets as many for each time
  const turns = moves.flatMap((move) => (move.turn ?? []).map(([, degrees]) => Math.ceil(Math.abs(degrees) / 360)));
  const count = FRAMES * Math.max(1, ...turns);
  const between = Array.from({ length: count }, (_, i) => i / count).filter((time) => time < last);
  const rounded = [0, 1, ...stops, ...between].map((time) => Math.round(time * 1e4) / 1e4);
  return [...new Set(rounded)].sort((a, b) => a - b);
}

/** One part's frames. In more than one move it gets them all, the first outermost. */
function framesOf(name: string, part: number, moves: Move[]): OwnFrames {
  const placed = moves.map((move) => ({ move, about: move.about ?? middleOf(name, part) }));
  const times = timesFor(moves);
  const has = (...tracks: TrackName[]) => moves.some((move) => tracks.some((track) => move[track]));

  const frames: OwnFrames = { part, about: placed[0].about, times };
  if (has('turn', 'x', 'y', 'sx', 'sy', 'lean')) {
    frames.matrix = times.map((time) => placed.map(({ move, about }) => matrixAt(move, about, time)).reduce(multiply));
    frames.transform = times.map((time) =>
      placed
        .map(({ move, about }) => functionsAt(move, about, frames.about, time))
        .filter(Boolean)
        .join(' '),
    );
  }
  if (has('opacity')) {
    frames.opacity = times.map((time) => moves.reduce((total, move) => total * valueAt(move.opacity, time, 1), 1));
  }
  if (has('dash')) {
    frames.dash = times.map((time) => moves.reduce((total, move) => total + valueAt(move.dash, time, 0), 0));
  }
  return frames;
}

/** Recipes worked out so far: a phone asks again each time it draws. */
const workedOut = new WeakMap<Move[], OwnFrames[]>();

/** A recipe's frames, one entry for each part it moves. */
export function ownFrames(name: IconName, { moves }: Recipe): OwnFrames[] {
  const known = workedOut.get(moves);
  if (known) return known;
  const parts = [...new Set(moves.map((move) => move.part))].sort((a, b) => a - b);
  const frames = parts.map((part) => framesOf(name, part, moves.filter((move) => move.part === part)));
  workedOut.set(moves, frames);
  return frames;
}
