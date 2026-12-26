import { ICON_PATHS, type IconName } from './paths';
import { parsePath, sample } from './geometry';

/**
 * How an icon's own motion (`animate="auto"`) is written and worked out. motions.ts has one recipe
 * for each icon, made of the moves below; `ownMotion` turns a recipe into frames, which the web
 * writes as CSS keyframes (motion.ts) and a phone hands to Animated (native.tsx). Both play the
 * same numbers.
 */

/** A value over one round: [time, value], times from 0 to 1. Eased in and out between two stops. */
type Track = readonly (readonly [number, number])[];
type Spot = readonly [number, number];

/** What one part does. Angles in degrees, distances on the 24 grid, sizes as a factor. */
export type Move = {
  /** The part's place in its path, or ALL. */
  part: number;
  /** What it turns, grows and leans about: the part's own middle when not given. */
  about?: Spot;
  turn?: Track;
  x?: Track;
  y?: Track;
  sx?: Track;
  sy?: Track;
  /** A lean, in degrees: the top goes one way while `about` stays. */
  lean?: Track;
  opacity?: Track;
  /** How much of the line is drawn away: 0 all there, 1 not started, -1 run out at its far end. */
  dash?: Track;
  /** No easing between stops, for a turn that never stops. */
  steady?: boolean;
};

export type Recipe = {
  /** One round, in ms, the rest at its end included. */
  duration: number;
  moves: Move[];
};

/** The icon as one. */
export const ALL = -1;

type Parts = number | readonly number[];
const list = (p: Parts): readonly number[] => (typeof p === 'number' ? [p] : p);
/** One move for each part, all alike. */
const same = (p: Parts, move: Omit<Move, 'part'>): Move[] => list(p).map((part) => ({ ...move, part }));

const TRACKS = ['turn', 'x', 'y', 'sx', 'sy', 'lean', 'opacity', 'dash'] as const;

/** The moves squeezed into a stretch of the round. Before and after it, they hold their first and last value. */
export const during = (from: number, to: number, ...moves: Move[][]): Move[] =>
  moves.flat().map((m) => {
    const out: Move = { ...m };
    for (const k of TRACKS) if (m[k]) out[k] = m[k]!.map(([t, v]) => [from + t * (to - from), v] as const);
    return out;
  });

/** The same move for one part after another, each starting `gap` after the one before. */
export const inTurn = (parts: readonly number[], gap: number, move: (part: number, place: number) => Move[]): Move[] =>
  parts.flatMap((p, k) => during(k * gap, 1 - (parts.length - 1 - k) * gap, move(p, k)));

/** Hangs from `about` and swings to rest: a bell, a sign. */
export const swing = (p: Parts, about: Spot, by: number) =>
  same(p, { about, turn: [[0, 0], [0.14, by], [0.36, -0.75 * by], [0.58, 0.5 * by], [0.79, -0.22 * by], [1, 0]] });
/** Turns `by` and stays there: only for a shape that looks the same after it. */
export const turn = (p: Parts, by: number, about?: Spot) => same(p, { about, turn: [[0, 0], [1, by]] });
/** A clock's hands run on (or back, `way` -1): the minute hand goes round three times while the hour hand goes once, so both end where they began. */
export const hands = (minute: number, hour: number, about: Spot, way: 1 | -1 = 1) => [...turn(minute, way * 1080, about), ...turn(hour, way * 360, about)];
/** The same, without ever stopping. */
export const spin = (p: Parts, by: number, about?: Spot) => same(p, { about, turn: [[0, 0], [1, by]], steady: true });
/** Turns there and back, with a stop on the way. */
export const tilt = (p: Parts, by: number, about?: Spot) => same(p, { about, turn: [[0, 0], [0.35, by], [0.6, by], [1, 0]] });
/** Goes there and back, a small step back first. */
export const nudge = (p: Parts, x: number, y: number) =>
  same(p, { x: [[0, 0], [0.2, -0.25 * x], [0.55, x], [1, 0]], y: [[0, 0], [0.2, -0.25 * y], [0.55, y], [1, 0]] });
/** Goes there, waits, comes back. */
export const slide = (p: Parts, x: number, y: number) =>
  same(p, { x: [[0, 0], [0.35, x], [0.65, x], [1, 0]], y: [[0, 0], [0.35, y], [0.65, y], [1, 0]] });
/** Leaves one way, fading, and comes in from the other side. */
export const pass = (p: Parts, x: number, y: number) =>
  same(p, {
    x: [[0, 0], [0.42, x], [0.421, -x], [1, 0]],
    y: [[0, 0], [0.42, y], [0.421, -y], [1, 0]],
    opacity: [[0, 1], [0.12, 1], [0.4, 0], [0.44, 0], [0.8, 1], [1, 1]],
  });
/** Drifts away and fades, then is back where it began: steam, notes, sparks. */
export const drift = (p: Parts, x: number, y: number) =>
  same(p, {
    x: [[0, 0], [0.6, x], [0.601, -0.4 * x], [1, 0]],
    y: [[0, 0], [0.6, y], [0.601, -0.4 * y], [1, 0]],
    opacity: [[0, 1], [0.2, 1], [0.58, 0], [0.62, 0], [1, 1]],
  });
/** Shakes from side to side, and settles. */
export const shiver = (p: Parts, x: number, y = 0) => {
  const t = (v: number): Track => [[0, 0], [0.12, v], [0.3, -v], [0.48, 0.7 * v], [0.66, -0.5 * v], [0.84, 0.25 * v], [1, 0]];
  return same(p, { x: t(x), y: t(y) });
};
/** Squashes, jumps and lands. `about` is the floor under it. */
export const hop = (p: Parts, height: number, about: Spot) =>
  same(p, {
    about,
    y: [[0, 0], [0.18, 0], [0.46, -height], [0.72, 0], [1, 0]],
    sy: [[0, 1], [0.18, 0.88], [0.32, 1.05], [0.46, 1], [0.72, 1], [0.82, 0.92], [1, 1]],
    sx: [[0, 1], [0.18, 1.07], [0.32, 0.97], [0.46, 1], [0.72, 1], [0.82, 1.05], [1, 1]],
  });
/** Swells and settles. */
export const pop = (p: Parts, to = 1.2, about?: Spot) =>
  same(p, { about, sx: [[0, 1], [0.35, to], [0.7, 1 - (to - 1) * 0.25], [1, 1]], sy: [[0, 1], [0.35, to], [0.7, 1 - (to - 1) * 0.25], [1, 1]] });
/** Goes to another size and back: across, and up and down. */
export const stretch = (p: Parts, sx: number, sy: number, about?: Spot) =>
  same(p, { about, sx: [[0, 1], [0.5, sx], [1, 1]], sy: [[0, 1], [0.5, sy], [1, 1]] });
/** Comes up from nothing, a little past its size, then settles. */
export const bloom = (p: Parts, about?: Spot) =>
  same(p, { about, sx: [[0, 1], [0.2, 0.05], [0.7, 1.12], [1, 1]], sy: [[0, 1], [0.2, 0.05], [0.7, 1.12], [1, 1]] });
/** Leans over from `about` one way, then the other, like grass. */
export const sway = (p: Parts, by: number, about: Spot) => same(p, { about, lean: [[0, 0], [0.25, by], [0.6, -0.7 * by], [0.85, 0.25 * by], [1, 0]] });
/** Dims and comes back. */
export const blink = (p: Parts, to = 0.15) => same(p, { opacity: [[0, 1], [0.4, to], [0.55, to], [1, 1]] });
/** Its line runs out at the far end and is drawn again from the start. */
export const redraw = (p: Parts) => same(p, { dash: [[0, 0], [0.4, -1.03], [0.401, 1.03], [1, 0]] });
/** The same, the other way round. */
export const redrawBack = (p: Parts) => same(p, { dash: [[0, 0], [0.4, 1.03], [0.401, -1.03], [1, 0]] });
/** Everything dims at once, then the parts light up one after another. */
export const lightUp = (parts: readonly number[], to = 0.15): Move[] =>
  parts.map((part, k) => {
    const start = 0.2 + (k * 0.6) / parts.length;
    return { part, opacity: [[0, 1], [0.15, to], [start, to], [Math.min(1, start + 0.22), 1], [1, 1]] };
  });
/** Lines draw in one after another, all gone at first. */
export const write = (parts: readonly number[]): Move[] =>
  parts.map((part, k) => {
    const step = 0.75 / parts.length;
    const start = 0.25 + k * step;
    return { part, opacity: [[0, 1], [0.15, 0], [start, 0], [start + 0.01, 1], [1, 1]], dash: [[0, 0], [0.15, 0], [0.151, 1.03], [start, 1.03], [start + step, 0]] };
  });
/** Grows from a side: `about` is a spot on it. */
export const grow = (p: Parts, about: Spot, way: 'up' | 'across' = 'up', from = 0.2): Move[] => {
  const t: Track = [[0, 1], [0.3, from], [0.75, 1.06], [1, 1]];
  return same(p, { about, ...(way === 'up' ? { sy: t } : { sx: t }) });
};
/** Turns over like a coin, about its upright middle. */
export const flip = (p: Parts, about?: Spot) => same(p, { about, sx: [[0, 1], [0.25, 0.04], [0.5, -1], [0.75, 0.04], [1, 1]] });
/** Shuts like an eye: flat for a moment. */
export const shut = (p: Parts, about?: Spot, to = 0.08) => same(p, { about, sy: [[0, 1], [0.42, to], [0.55, to], [1, 1]] });
/** Looks one way, then the other, then ahead. */
export const look = (p: Parts, x: number, y = 0) =>
  same(p, {
    x: [[0, 0], [0.18, -x], [0.4, -x], [0.6, x], [0.82, x], [1, 0]],
    y: [[0, 0], [0.18, -y], [0.4, -y], [0.6, y], [0.82, y], [1, 0]],
  });
/** Two soft beats, as a heart. */
export const beat = (p: Parts, to = 1.14, about?: Spot) => {
  const t: Track = [[0, 1], [0.2, to], [0.4, 1.02], [0.6, 1 + (to - 1) * 0.7], [1, 1]];
  return same(p, { about, sx: t, sy: t });
};
/** Up, and back down. */
export const lift = (p: Parts, height: number) => same(p, { y: [[0, 0], [0.5, -height], [1, 0]] });

/** An icon's recipe: its length in ms, then its moves in the first `active` of the round. The rest is still. */
export const recipe = (duration: number, active: number, ...moves: Move[][]): Recipe => ({ duration, moves: during(0, active, ...moves) });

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
export const r3 = (v: number) => Math.round(v * 1000) / 1000 || 0;

const ease = (u: number) => (1 - Math.cos(Math.PI * u)) / 2;

function valueAt(track: Track | undefined, t: number, rest: number, steady?: boolean): number {
  if (!track) return rest;
  if (t <= track[0][0]) return track[0][1];
  for (let i = 1; i < track.length; i++) {
    const [t0, v0] = track[i - 1];
    const [t1, v1] = track[i];
    if (t <= t1) {
      const u = (t - t0) / (t1 - t0 || 1);
      return v0 + (v1 - v0) * (steady ? u : ease(u));
    }
  }
  return track[track.length - 1][1];
}

const multiply = (m: number[], n: number[]) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

function matrixAt(m: Move, about: Spot, t: number): number[] {
  const at = (k: (typeof TRACKS)[number], rest: number) => valueAt(m[k], t, rest, m.steady);
  const angle = (at('turn', 0) * Math.PI) / 180;
  const lean = Math.tan((at('lean', 0) * Math.PI) / 180);
  const [cos, sin, sx, sy] = [Math.cos(angle), Math.sin(angle), at('sx', 1), at('sy', 1)];
  const [cx, cy] = about;
  return [[1, 0, 0, 1, cx + at('x', 0), cy + at('y', 0)], [cos, sin, -sin, cos, 0, 0], [1, 0, -lean, 1, 0, 0], [sx, 0, 0, sy, 0, 0], [1, 0, 0, 1, -cx, -cy]].reduce(multiply);
}

/** The same as CSS functions, for an element that turns about `origin`. The same functions at every `t`, so a browser can go from one to the next. */
function functionsAt(m: Move, about: Spot, origin: Spot, t: number): string {
  const at = (k: (typeof TRACKS)[number], rest: number) => r3(valueAt(m[k], t, rest, m.steady));
  const [dx, dy] = [about[0] - origin[0], about[1] - origin[1]];
  const away = dx !== 0 || dy !== 0;
  return [
    (away || m.x || m.y) && `translate(${r3(dx + at('x', 0))}px,${r3(dy + at('y', 0))}px)`,
    m.turn && `rotate(${at('turn', 0)}deg)`,
    m.lean && `skewX(${-at('lean', 0)}deg)`,
    (m.sx || m.sy) && `scale(${at('sx', 1)},${at('sy', 1)})`,
    away && `translate(${r3(-dx)}px,${r3(-dy)}px)`,
  ].filter(Boolean).join(' ');
}

/** The middle of a part, or of the box for ALL. */
function middle(name: string, part: number): Spot {
  if (part === ALL) return [12, 12];
  const points = parsePath((ICON_PATHS as Record<string, string>)[name].split(/(?=M)/)[part]).flatMap((s) => sample(s, 12));
  const mid = (k: 0 | 1) => (Math.min(...points.map((p) => p[k])) + Math.max(...points.map((p) => p[k]))) / 2;
  return [mid(0), mid(1)];
}

/** Frames this close together, besides a move's own stops, look smooth with straight lines between them. A part that goes round more than once gets as many for each time. */
const FRAMES = 48;

/** Recipes worked out so far: a phone asks again each time it draws. */
const worked = new WeakMap<Move[], OwnFrames[]>();

/** A recipe's frames, one entry for each part it moves (a part in two moves gets both, the first outermost). */
export function ownFrames(name: IconName, { moves }: Recipe): OwnFrames[] {
  const known = worked.get(moves);
  if (known) return known;
  const parts = [...new Set(moves.map((m) => m.part))].sort((a, b) => a - b);
  const frames = parts.map((part) => {
    const mine = moves.filter((m) => m.part === part).map((m) => ({ m, about: m.about ?? middle(name, part) }));
    const stops = mine.flatMap(({ m }) => TRACKS.flatMap((k) => (m[k] ?? []).map(([t]) => t)));
    const last = Math.max(...stops);
    const rounds = Math.max(1, ...mine.map(({ m }) => Math.ceil(Math.max(0, ...(m.turn ?? []).map(([, v]) => Math.abs(v))) / 360)));
    const count = FRAMES * rounds;
    const all = [...new Set([0, 1, ...stops, ...Array.from({ length: count }, (_, i) => i / count).filter((t) => t < last)].map((t) => Math.round(t * 1e4) / 1e4))];
    const times = all.sort((a, b) => a - b);
    const has = (...keys: (typeof TRACKS)[number][]) => mine.some(({ m }) => keys.some((k) => m[k]));
    const out: OwnFrames = { part, about: mine[0].about, times };
    if (has('turn', 'x', 'y', 'sx', 'sy', 'lean')) {
      out.matrix = times.map((t) => mine.map(({ m, about }) => matrixAt(m, about, t)).reduce(multiply));
      out.transform = times.map((t) => mine.map(({ m, about }) => functionsAt(m, about, out.about, t)).filter(Boolean).join(' '));
    }
    if (has('opacity')) out.opacity = times.map((t) => mine.reduce((v, { m }) => v * valueAt(m.opacity, t, 1), 1));
    if (has('dash')) out.dash = times.map((t) => mine.reduce((v, { m }) => v + valueAt(m.dash, t, 0), 0));
    return out;
  });
  worked.set(moves, frames);
  return frames;
}
