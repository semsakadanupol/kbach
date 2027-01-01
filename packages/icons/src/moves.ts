/**
 * The moves an icon's own motion (`animate="auto"`) is made of. motions.ts has one recipe for each
 * icon, put together from these; own.ts works a recipe out into frames.
 */

/** A value over one round: [time, value], times from 0 to 1. Eased in and out between two stops. */
export type Track = readonly (readonly [number, number])[];
export type Spot = readonly [number, number];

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

export const TRACKS = ['turn', 'x', 'y', 'sx', 'sy', 'lean', 'opacity', 'dash'] as const;

/** The moves squeezed into a stretch of the round. Before and after it, they hold their first and last value. */
export const during = (from: number, to: number, ...moves: Move[][]): Move[] =>
  moves.flat().map((move) => {
    const squeezed: Move = { ...move };
    for (const name of TRACKS) {
      const track = move[name];
      if (track) squeezed[name] = track.map(([time, value]) => [from + time * (to - from), value] as const);
    }
    return squeezed;
  });

/** The same move for one part after another, each starting `gap` after the one before. */
export const inTurn = (parts: readonly number[], gap: number, move: (part: number, place: number) => Move[]): Move[] =>
  parts.flatMap((p, k) => during(k * gap, 1 - (parts.length - 1 - k) * gap, move(p, k)));

/** Hangs from `about` and swings to rest: a bell, a sign. */
export const swing = (p: Parts, about: Spot, by: number) =>
  same(p, {
    about,
    turn: [[0, 0], [0.14, by], [0.36, -0.75 * by], [0.58, 0.5 * by], [0.79, -0.22 * by], [1, 0]],
  });
/** Turns `by` and stays there: only for a shape that looks the same after it. */
export const turn = (p: Parts, by: number, about?: Spot) => same(p, { about, turn: [[0, 0], [1, by]] });
/**
 * A clock's hands run on (or back, `way` -1): the minute hand goes round three times while the hour
 * hand goes once, so both end where they began.
 */
export const hands = (minute: number, hour: number, about: Spot, way: 1 | -1 = 1) => [
  ...turn(minute, way * 3 * 360, about),
  ...turn(hour, way * 360, about),
];
/** The same, without ever stopping. */
export const spin = (p: Parts, by: number, about?: Spot) => same(p, { about, turn: [[0, 0], [1, by]], steady: true });
/** Turns there and back, with a stop on the way. */
export const tilt = (p: Parts, by: number, about?: Spot) =>
  same(p, { about, turn: [[0, 0], [0.35, by], [0.6, by], [1, 0]] });
/** Goes there and back, a small step back first. */
export const nudge = (p: Parts, x: number, y: number) =>
  same(p, {
    x: [[0, 0], [0.2, -0.25 * x], [0.55, x], [1, 0]],
    y: [[0, 0], [0.2, -0.25 * y], [0.55, y], [1, 0]],
  });
/** Goes there, waits, comes back. */
export const slide = (p: Parts, x: number, y: number) =>
  same(p, {
    x: [[0, 0], [0.35, x], [0.65, x], [1, 0]],
    y: [[0, 0], [0.35, y], [0.65, y], [1, 0]],
  });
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
  const shake = (by: number): Track => [
    [0, 0], [0.12, by], [0.3, -by], [0.48, 0.7 * by], [0.66, -0.5 * by], [0.84, 0.25 * by], [1, 0],
  ];
  return same(p, { x: shake(x), y: shake(y) });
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
export const pop = (p: Parts, to = 1.2, about?: Spot) => {
  const size: Track = [[0, 1], [0.35, to], [0.7, 1 - (to - 1) * 0.25], [1, 1]];
  return same(p, { about, sx: size, sy: size });
};
/** Goes to another size and back: across, and up and down. */
export const stretch = (p: Parts, sx: number, sy: number, about?: Spot) =>
  same(p, { about, sx: [[0, 1], [0.5, sx], [1, 1]], sy: [[0, 1], [0.5, sy], [1, 1]] });
/** Comes up from nothing, a little past its size, then settles. */
export const bloom = (p: Parts, about?: Spot) => {
  const size: Track = [[0, 1], [0.2, 0.05], [0.7, 1.12], [1, 1]];
  return same(p, { about, sx: size, sy: size });
};
/** Leans over from `about` one way, then the other, like grass. */
export const sway = (p: Parts, by: number, about: Spot) =>
  same(p, { about, lean: [[0, 0], [0.25, by], [0.6, -0.7 * by], [0.85, 0.25 * by], [1, 0]] });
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
    return {
      part,
      opacity: [[0, 1], [0.15, 0], [start, 0], [start + 0.01, 1], [1, 1]],
      dash: [[0, 0], [0.15, 0], [0.151, 1.03], [start, 1.03], [start + step, 0]],
    };
  });
/** Grows from a side: `about` is a spot on it. */
export const grow = (p: Parts, about: Spot, way: 'up' | 'across' = 'up', from = 0.2): Move[] => {
  const size: Track = [[0, 1], [0.3, from], [0.75, 1.06], [1, 1]];
  return same(p, way === 'up' ? { about, sy: size } : { about, sx: size });
};
/** Turns over like a coin, about its upright middle. */
export const flip = (p: Parts, about?: Spot) =>
  same(p, { about, sx: [[0, 1], [0.25, 0.04], [0.5, -1], [0.75, 0.04], [1, 1]] });
/** Shuts like an eye: flat for a moment. */
export const shut = (p: Parts, about?: Spot, to = 0.08) =>
  same(p, { about, sy: [[0, 1], [0.42, to], [0.55, to], [1, 1]] });
/** Looks one way, then the other, then ahead. */
export const look = (p: Parts, x: number, y = 0) =>
  same(p, {
    x: [[0, 0], [0.18, -x], [0.4, -x], [0.6, x], [0.82, x], [1, 0]],
    y: [[0, 0], [0.18, -y], [0.4, -y], [0.6, y], [0.82, y], [1, 0]],
  });
/** Two soft beats, as a heart. */
export const beat = (p: Parts, to = 1.14, about?: Spot) => {
  const size: Track = [[0, 1], [0.2, to], [0.4, 1.02], [0.6, 1 + (to - 1) * 0.7], [1, 1]];
  return same(p, { about, sx: size, sy: size });
};
/** Up, and back down. */
export const lift = (p: Parts, height: number) => same(p, { y: [[0, 0], [0.5, -height], [1, 0]] });

/** An icon's recipe: its length in ms, then its moves in the first `active` of the round. The rest is still. */
export const recipe = (duration: number, active: number, ...moves: Move[][]): Recipe => ({
  duration,
  moves: during(0, active, ...moves),
});
