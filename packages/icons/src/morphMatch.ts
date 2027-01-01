import { along, distance, turned, type Line, type Point, type Shape } from './morphShapes';

/** Which shape of one icon becomes which of another, and which point goes where. */

/** `n` wrapped into 0 to `size`. */
const wrap = (n: number, size: number) => ((n % size) + size) % size;

/** How a line lies best on another: which way round, and for closed ones, where to start. */
type Fit = { shift: number; backwards: boolean; cost: number };

/** How many points are compared. */
const FIT_POINTS = 24;

export function fit(a: Line, b: Line, angle: number): Fit {
  const count = FIT_POINTS;
  const closed = a.closed && b.closed;
  const shares = Array.from({ length: count }, (_, k) => k / (closed ? count : count - 1));
  const from = shares.map((share) => along(a, share));
  const to = shares.map((share) => turned(along(b, share), -angle));

  let best: Fit = { shift: 0, backwards: false, cost: Infinity };
  for (const backwards of [false, true]) {
    for (let start = 0; start < (closed ? count : 1); start++) {
      const partner = (k: number) => {
        if (closed) return wrap((backwards ? -k : k) + start, count);
        return backwards ? count - 1 - k : k;
      };
      let total = 0;
      for (let k = 0; k < count; k++) total += distance(from[k], to[partner(k)]);
      const cost = total / count;
      if (cost < best.cost - 1e-6) best = { shift: start / count, backwards, cost };
    }
  }
  return best;
}

/** Two matched shapes: the points of each, one to one, every corner of both among them. */
export type Pair = {
  a: Shape;
  b: Shape;
  from: Point[];
  to: Point[];
  closed: boolean;
  /** The same shape in the same place: nothing to move. */
  still: boolean;
};

/** How far apart the points along a pair of lines may be, besides their corners: near enough for a small loop to stay round. */
const SPACING = 0.5;

/** Goes with the turn: `to` is in the place it has before the icon turns by `angle`. */
export function pairUp(a: Shape, b: Shape, angle: number): Pair {
  const { shift, backwards } = fit(a.line, b.line, angle);
  const closed = a.line.closed && b.line.closed;
  // a share of the way along one line, as the share along the other
  const shareOnB = (share: number) => {
    if (closed) return wrap((backwards ? -share : share) + shift, 1);
    return backwards ? 1 - share : share;
  };
  const shareOnA = (share: number) => {
    if (closed) return wrap(backwards ? shift - share : share - shift, 1);
    return backwards ? 1 - share : share;
  };

  const count = Math.max(24, Math.ceil(Math.max(a.line.length, b.line.length) / SPACING));
  const even = Array.from({ length: count + 1 }, (_, k) => k / count);
  const all = [...even, ...a.line.corners, ...b.line.corners.map(shareOnA)];
  const shares = [...new Set(all.map((share) => Math.round(share * 1e5) / 1e5))]
    .filter((share) => !closed || share < 1)
    .sort((x, y) => x - y);

  const from = shares.map((share) => along(a.line, share));
  const to = shares.map((share) => turned(along(b.line, shareOnB(share)), -angle));
  const still = !angle && from.every((point, k) => distance(point, to[k]) < 0.02);
  return { a, b, from, to, closed, still };
}

/** A match this poor is none, if there's another: the part leaves, and the other one arrives. */
const TOO_FAR = 13;
/** What a shape without a partner costs. */
const ALONE = 4;

export type Match = {
  /** Places in `a` and `b`. */
  pairs: [number, number][];
  /** How far the whole change is. */
  cost: number;
};

/** Pairs the shapes of two icons: identical ones first, then the nearest. */
export function match(a: Shape[], b: Shape[], angle: number): Match {
  const options: { i: number; j: number; distance: number; cost: number }[] = [];
  a.forEach((p, i) =>
    b.forEach((q, j) => {
      if (!canPair(p, q)) return;
      const { cost: distance } = fit(p.line, q.line, angle);
      let cost = distance;
      if (distance > 0.02) {
        cost += 9 * Number(p.line.closed !== q.line.closed) + 2 * Math.abs(p.fill - q.fill);
        // three bars into two: the outer ones stay a pair, by their order
        cost += 5 * Math.abs(i / Math.max(1, a.length - 1) - j / Math.max(1, b.length - 1));
      }
      options.push({ i, j, distance, cost });
    }),
  );
  options.sort((x, y) => x.cost - y.cost);

  const usedA = new Set<number>();
  const usedB = new Set<number>();
  const pairs: [number, number][] = [];
  let total = 0;
  for (const { i, j, distance, cost } of options) {
    if (usedA.has(i) || usedB.has(j)) continue;
    // (one pair at least: something must carry the eye from the old icon to the new)
    if (cost > TOO_FAR && pairs.length) continue;
    usedA.add(i);
    usedB.add(j);
    pairs.push([i, j]);
    total += distance;
  }
  return { pairs, cost: total + ALONE * (a.length + b.length - 2 * pairs.length) };
}

/** A cut in the mask only becomes a cut of the same kind. */
function canPair(p: Shape, q: Shape): boolean {
  if (p.layer !== 'mask' && q.layer !== 'mask') return true;
  return p.layer === q.layer && p.ink === q.ink && p.fill === q.fill;
}
