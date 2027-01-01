import { fit, match, pairUp, type Pair } from './morphMatch';
import { along, distance, mix, turned, type Line, type Point, type Shape } from './morphShapes';

/** From one set of shapes to another: matched shapes bend into each other, the rest leave or arrive. */

export const ease = (u: number) => {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  return u * u * (3 - 2 * u);
};

/** When a part with no match has left, and when one that arrives sets out. */
const GONE = 0.65;
const COMES = 0.3;
/** Rays, spokes and ticks swirl as they leave or arrive, when there are this many. */
const SWIRL_FROM = 4;
const SWIRL = Math.PI / 4;

/** Two shapes in the same place, one in the mask and one not: they travel together, one fading into the other. */
type Swap = { i: number; j: number; pair: Pair };

/**
 * The shapes at any moment of a change from `a` to `b` (`u`, 0 to 1).
 *
 * They are painted in the old icon's order for the first half and the new one's after: in a mask,
 * what comes later covers what came before.
 */
export function bend(a: Shape[], b: Shape[]): (u: number) => Shape[] {
  const angle = bestTurn(a.filter(isSeen), b.filter(isSeen));

  // what each new shape (its place in `b`) comes from
  const pairs = new Map<number, { i: number; pair: Pair }>();
  for (const [i, j] of matchByLayer(a, b, angle)) pairs.set(j, { i, pair: pairUp(a[i], b[j], angle) });
  const paired = new Set([...pairs.values()].map(({ i }) => i));
  const swaps = findSwaps(a, b, paired, pairs, angle);

  const leaving = a.filter((_, i) => !paired.has(i) && !swaps.some((swap) => swap.i === i));
  const arriving = b.filter((_, j) => !pairs.has(j) && !swaps.some((swap) => swap.j === j));
  const swirlOut = swirlOf(leaving, angle);
  const swirlIn = swirlOf(arriving, angle);

  return (u) => {
    const eased = ease(u);
    const turn = angle * eased;
    const isEarly = u < 0.5;
    const painted: { order: number; shape: Shape }[] = [];
    /** `i` and `j`: the shape's places in the old icon and the new one. */
    const paint = (shape: Shape, i: number, j: number) => painted.push({ order: isEarly ? i : j, shape });
    /** A shape that has no place in the old icon goes after all of its own. */
    const afterOld = (j: number) => a.length + j;

    if (u < GONE) {
      const gone = ease(u / GONE);
      for (const shape of leaving) paint(partly(shape, 1 - gone, turn + swirlOut * gone), a.indexOf(shape), -1);
    }

    b.forEach((shape, j) => {
      const match = pairs.get(j);
      if (match) {
        paint(between(match.pair, u, angle), match.i, j);
        return;
      }

      const swap = swaps.find((candidate) => candidate.j === j);
      if (swap) {
        const line = { ...lineBetween(swap.pair, eased, turn), closed: true, length: shape.line.length };
        paint({ ...a[swap.i], line, shown: 1 - ease(u * 2) }, swap.i, -1);
        paint({ ...shape, line, shown: ease(u * 2 - 1) }, afterOld(j), j);
        return;
      }

      const come = (u - COMES) / (1 - COMES);
      if (come <= 0) return;
      const arrived = ease(come);
      paint(partly(shape, arrived, angle * (eased - 1) - swirlIn * (1 - arrived)), afterOld(j), j);
    });

    return painted.sort((x, y) => x.order - y.order).map(({ shape }) => shape);
  };
}

const isInMask = (shape: Shape) => shape.layer === 'mask';
const isSeen = (shape: Shape) => !isInMask(shape);

/** Turned as a whole, does one icon lie on the other (an arrow, a plus and a cross)? Then the change is a turn by this angle. */
function bestTurn(a: Shape[], b: Shape[]): number {
  const straight = match(a, b, 0);
  // a shape both have (a switch's track, a badge's circle) stays put, and so does the icon
  const isAnchored = straight.pairs.some(([i, j]) => {
    const [p, q] = [a[i].line, b[j].line];
    return p.closed && q.closed && fit(p, q, 0).cost < 0.05;
  });
  if (straight.cost <= 1 || isAnchored) return 0;

  let best = { angle: 0, cost: straight.cost * 0.45 };
  for (const degrees of [45, -45, 90, -90, 135, -135, 180]) {
    const angle = (degrees * Math.PI) / 180;
    const { cost } = match(a, b, angle);
    if (cost < best.cost - 0.05) best = { angle, cost };
  }
  return best.angle;
}

/** Pairs of places in `a` and `b`: the shapes that show among themselves, then those in the mask. */
function matchByLayer(a: Shape[], b: Shape[], angle: number): [number, number][] {
  const placesOf = (shapes: Shape[], belongs: (shape: Shape) => boolean) =>
    shapes.flatMap((shape, place) => (belongs(shape) ? [place] : []));

  return [isSeen, isInMask].flatMap((belongs) => {
    const [inA, inB] = [placesOf(a, belongs), placesOf(b, belongs)];
    const { pairs } = match(inA.map((i) => a[i]), inB.map((j) => b[j]), angle);
    return pairs.map(([i, j]): [number, number] => [inA[i], inB[j]]);
  });
}

/** A filled knob in one icon that is a hole in the other (a switch). */
function findSwaps(a: Shape[], b: Shape[], paired: Set<number>, pairs: Map<number, unknown>, angle: number): Swap[] {
  const swaps: Swap[] = [];
  const isFilledShape = (shape: Shape) => shape.fill && shape.line.closed;
  a.forEach((p, i) => {
    if (paired.has(i) || !isFilledShape(p)) return;
    const j = b.findIndex((q, place) => {
      const isFree = !pairs.has(place) && !swaps.some((swap) => swap.j === place);
      const isAlike = isFilledShape(q) && Math.abs(q.line.length / p.line.length - 1) < 0.25;
      return isFree && isAlike && isInMask(p) !== isInMask(q);
    });
    if (j >= 0) swaps.push({ i, j, pair: pairUp(p, b[j], angle) });
  });
  return swaps;
}

/** How far these shapes swirl as they leave or arrive: only many lines do, and only when the icon itself doesn't turn. */
function swirlOf(shapes: Shape[], angle: number): number {
  const lines = shapes.filter((shape) => isSeen(shape) && !shape.line.closed);
  return !angle && lines.length >= SWIRL_FROM ? SWIRL : 0;
}

/** A matched shape on its way. */
function between({ a, b, closed, still, from, to }: Pair, u: number, angle: number): Shape {
  const eased = ease(u);
  // the layer changes hands half way, when the gaps around a separate part are closed
  const now = u < 0.5 ? a : b;
  return {
    line: still ? b.line : { ...lineBetween({ from, to }, eased, angle * eased), closed, length: 1 },
    layer: still && a.layer !== b.layer ? 'under' : now.layer,
    fill: mix(a.fill, b.fill, eased),
    width: mix(a.width, b.width, eased),
    ink: b.ink,
    tint: mix(a.tint, b.tint, eased),
    apart: now.apart,
    shown: mix(a.shown, b.shown, eased),
  };
}

function lineBetween({ from, to }: Pick<Pair, 'from' | 'to'>, eased: number, turn: number) {
  const points = from.map((p, k) => turned([mix(p[0], to[k][0], eased), mix(p[1], to[k][1], eased)], turn));
  return { points, at: points.map((_, k) => k / (points.length - 1)), corners: [] };
}

/** A shape partly there (`u`, 0 to 1): a closed shape at a smaller size, a line drawn out from the icon's middle. */
function partly(shape: Shape, u: number, angle: number): Shape {
  const line = shape.line.closed ? shrunk(shape.line, u) : drawnOut(shape.line, u);
  return {
    ...shape,
    // the round end of a line of no length is a dot: thin it away
    width: shape.width * Math.min(1, u * 4),
    line: { ...line, points: line.points.map((point) => turned(point, angle)), length: line.length * u },
  };
}

function shrunk(line: Line, u: number): Line {
  const [cx, cy] = middleOf(line.points);
  return { ...line, points: line.points.map(([x, y]): Point => [cx + (x - cx) * u, cy + (y - cy) * u]) };
}

function drawnOut(line: Line, u: number): Line {
  const center: Point = [12, 12];
  const isOutward = distance(along(line, 0), center) <= distance(along(line, 1), center);
  const [start, end] = isOutward ? [0, u] : [1 - u, 1];
  const isKept = (share: number) => share > start && share < end;
  // where the points are, along the line that's left: a change can go on from it (`along` reads both lists)
  const shareLeft = (share: number) => (share - start) / (end - start);
  return {
    ...line,
    points: [along(line, start), ...line.points.filter((_, k) => isKept(line.at[k])), along(line, end)],
    at: [0, ...line.at.filter(isKept).map(shareLeft), 1],
    corners: [0, ...line.corners.filter(isKept).map(shareLeft), 1],
  };
}

function middleOf(points: readonly Point[]): Point {
  const middle = (axis: 0 | 1) => {
    const values = points.map((point) => point[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  return [middle(0), middle(1)];
}
