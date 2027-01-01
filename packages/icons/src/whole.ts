import { iconParts, round2 } from './drawing';
import { isClosed, parsePath, sample } from './geometry';

/**
 * Where an animation of the whole icon takes place, worked out from the drawing: the point it turns
 * and grows about, and where its stars are. Only an icon that animates asks.
 */

type Spot = [x: number, y: number];
/** x, y and radius on the 24 grid, partly outside it. */
export type Star = [x: number, y: number, radius: number];

type Shape = { points: Spot[]; closed: boolean };

/** An icon's lines as points, close enough together to measure to. */
function shapesOf(name: string): Shape[] {
  return (iconParts(name) ?? []).flatMap(({ d }) =>
    parsePath(d).map((sub) => ({ points: sample(sub, 16, 24) as Spot[], closed: isClosed(sub) })));
}

/** Remembers what `work` gave for each icon. */
function once<T>(work: (name: string) => T): (name: string) => T {
  const known = new Map<string, T>();
  return (name) => {
    if (!known.has(name)) known.set(name, work(name));
    return known.get(name)!;
  };
}

// ── The middle ──────────────────────────────────────────────────────────────

/** Closer to the box's middle than this, an icon turns about the box's. */
const OFF_CENTER = 0.7;

/** Their round body is in the middle of the box, and what sticks out of it moves the middle of the drawing. */
const ROUND = new Set(['watch', 'spinner']);

/**
 * The middle of what an icon draws, where that isn't the middle of its box: a play mark or a
 * broom turned about the box's middle swings to one side.
 */
export const middleOf = once((name): Spot => {
  const points = shapesOf(name).flatMap((shape) => shape.points);
  if (!points.length || ROUND.has(name)) return [12, 12];
  const middle = (axis: 0 | 1) => {
    const along = points.map((p) => p[axis]);
    return (Math.min(...along) + Math.max(...along)) / 2;
  };
  const [x, y] = [middle(0), middle(1)];
  return Math.hypot(x - 12, y - 12) < OFF_CENTER ? [12, 12] : [round2(x), round2(y)];
});

// ── The stars ───────────────────────────────────────────────────────────────

/** Which way each star is from the middle, in degrees clockwise from the right, and its radius. */
const STARS: readonly (readonly [angle: number, radius: number])[] = [
  [-45, 4],
  [135, 3],
  [8, 2.2],
];

/** How far a star may turn from its own direction to come closer to the icon. */
const TURNS = [0, -12, 12, -24, 24];
/** Free space between a star and the middle of a line. */
const GAP = 1.1;
/** A four-pointed star is thin between its points: it may come this much of its radius closer. */
const THIN = 0.72;
const NEAREST = 6;
const FARTHEST = 16;

/** Whether a point is inside a closed shape (even-odd). */
function isInside([x, y]: Spot, { points, closed }: Shape): boolean {
  if (!closed) return false;
  let odd = false;
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) odd = !odd;
  });
  return odd;
}

/**
 * Three four-pointed stars for `sparkle`, each in the free space on its side of the icon: as
 * close as it comes without touching a line or standing in a filled body, where solid hides it.
 */
export const starsOf = once((name): Star[] => {
  const shapes = shapesOf(name);
  const isFree = (spot: Spot, room: number) =>
    shapes.every((shape) => !isInside(spot, shape) && shape.points.every(([x, y]) => Math.hypot(x - spot[0], y - spot[1]) >= room));

  const placed: Star[] = [];
  for (const [angle, radius] of STARS) {
    const room = radius * THIN + GAP;
    const clear = (spot: Spot) =>
      isFree(spot, room) && placed.every(([x, y, other]) => Math.hypot(x - spot[0], y - spot[1]) >= radius + other);
    let best: { spot: Spot; far: number } | undefined;
    for (const turn of TURNS) {
      const way = ((angle + turn) * Math.PI) / 180;
      const at = (far: number): Spot => [12 + far * Math.cos(way), 12 + far * Math.sin(way)];
      // from outside inwards, so a star never lands in a gap within the icon
      let far = FARTHEST;
      while (far > NEAREST && clear(at(far - 0.25))) far -= 0.25;
      if (!best || far < best.far - 0.5) best = { spot: at(far), far };
    }
    placed.push([round2(best!.spot[0]), round2(best!.spot[1]), radius]);
  }
  return placed;
});

/** One star's path: four points, the sides curving in. */
export function starPath([x, y, radius]: Star): string {
  const waist = radius * 0.12;
  const spot = (dx: number, dy: number) => `${round2(x + dx)} ${round2(y + dy)}`;
  return (
    `M${spot(0, -radius)}` +
    `Q${spot(waist, -waist)} ${spot(radius, 0)}` +
    `Q${spot(waist, waist)} ${spot(0, radius)}` +
    `Q${spot(-waist, waist)} ${spot(-radius, 0)}` +
    `Q${spot(-waist, -waist)} ${spot(0, -radius)}Z`
  );
}
