import { parsePath, sample } from './geometry';
import { iconParts, iconPlan, waterPlan, type IconNode, type IconVariant } from './plan';

/**
 * A change from one icon, or one look, to another, drawn frame by frame (the `morph` prop):
 *
 *   another look of the same icon   water rises to the fuller look, or drains from it (waterPlan)
 *   another icon                    each part bends into its nearest match in the other
 *
 * `Morph` gives the nodes for any moment. What runs the clock and puts them on the screen is
 * morphDom.ts on the web and native.tsx on a phone. A change can be interrupted: the next one
 * starts from the shapes on screen, not from an icon.
 */
export type Look = { name: string; variant: IconVariant; tone?: string };

type Point = readonly [number, number];
/** A line as many points, and how far along it each is (0 to 1). `corners`: the ends of its segments and a few spots on each curve, which a morph must not cut off. */
type Line = { points: Point[]; at: number[]; corners: number[]; closed: boolean; length: number };

/** One shape on screen: a part, or what a part paints in the solid look's mask. */
type Shape = {
  line: Line;
  /** The layer it is painted in: the mask, the group under that mask, or on top of it. */
  layer: 'mask' | 'under' | 'top';
  /** How much of its inside shows, 0 to 1. */
  fill: number;
  /** Its line's width: 0 for a shape with only an inside. */
  width: number;
  /** Black cuts out and white puts back, in the mask. currentColor elsewhere. */
  ink: string;
  /** Duotone's tint: how much of it. */
  tint: number;
  /** Less than 1 while it changes hands with a shape in another layer. */
  shown: number;
  /** A piece on top is tinted by itself. The bodies and their holes share one tint. */
  apart: boolean;
};

/** How far apart the points along a pair of lines may be, besides their corners: near enough for a small loop to stay round. */
const SPACING = 0.5;

function lineOf(d: string): Line[] {
  return parsePath(d).map((sub) => {
    const points = sample(sub, 48);
    const at = [0];
    for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const length = at[at.length - 1] || 1e-6;
    const corners = [0];
    let i = 0;
    for (const s of sub.segments) {
      if (s.type === 'L') corners.push(at[++i] / length);
      else for (let k = 0; k < 6; k++) corners.push(at[(i += 8)] / length);
    }
    const [a, b] = [points[0], points[points.length - 1]];
    return { points, at: at.map((v) => v / length), corners, closed: length > 0.5 && (sub.closed || Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02), length };
  });
}

/** The point a share of the way along. */
function along({ points, at }: Line, f: number): Point {
  if (f <= 0) return points[0];
  if (f >= 1) return points[points.length - 1];
  let lo = 0;
  let hi = at.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (at[mid] <= f) lo = mid;
    else hi = mid;
  }
  const u = (f - at[lo]) / (at[hi] - at[lo] || 1);
  return [points[lo][0] + (points[hi][0] - points[lo][0]) * u, points[lo][1] + (points[hi][1] - points[lo][1]) * u];
}

/** An icon's look as shapes, taken from its plan, so the first and last frames are the icon itself. */
function shapesOf(look: Look): Shape[] {
  const parts = iconParts(look.name);
  const nodes = iconPlan(look.name, { id: 'x', variant: look.variant });
  if (!parts || !nodes) return [];
  const out: Shape[] = [];
  const visit = (node: IconNode, layer: Shape['layer'], width: number) => {
    if (node.tag === 'rect' || node.role === 'tone') return;
    const own = node.attrs['stroke-width'];
    const w = own === undefined ? width : Number(own);
    if (node.tag !== 'path') {
      const inner = node.tag === 'mask' ? 'mask' : node.attrs.mask ? 'under' : layer;
      node.children?.forEach((c) => visit(c, inner, w));
      return;
    }
    const { d, fill, stroke } = node.attrs;
    const inMask = layer === 'mask';
    const kind = node.index === undefined ? '' : parts[node.index].kind;
    for (const line of lineOf(String(d))) {
      out.push({
        line,
        layer,
        fill: fill && fill !== 'none' ? 1 : 0,
        width: stroke === 'none' ? 0 : w,
        ink: inMask ? String(stroke === 'none' ? fill : stroke) : 'currentColor',
        tint: !inMask && look.variant === 'duotone' && 'bhp'.includes(kind || 'l') ? 1 : 0,
        apart: kind === 'p',
        shown: 1,
      });
    }
  };
  nodes.forEach((n) => visit(n, 'top', 1.5));
  return out;
}

const turned = (p: Point, angle: number): Point => {
  if (!angle) return p;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const [x, y] = [p[0] - 12, p[1] - 12];
  return [12 + x * cos - y * sin, 12 + x * sin + y * cos];
};

const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const ease = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
/** The water's level: nearly steady, so it can be followed. */
const flowing = (u: number) => mix(u, ease(u), 0.6);

/** Where a line's points go so it lies best on another: which way round, and for a closed one, where to start. */
function fit(a: Line, b: Line, angle: number): { shift: number; back: boolean; cost: number } {
  const n = 24;
  const share = (k: number) => (a.closed && b.closed ? k / n : k / (n - 1));
  const from = Array.from({ length: n }, (_, k) => along(a, share(k)));
  const to = Array.from({ length: n }, (_, k) => turned(along(b, share(k)), -angle));
  let best = { shift: 0, back: false, cost: Infinity };
  for (const back of [false, true]) {
    for (let s = 0; s < (a.closed && b.closed ? n : 1); s++) {
      let cost = 0;
      for (let k = 0; k < n; k++) {
        const j = a.closed && b.closed ? (((back ? -k : k) + s) % n + n) % n : back ? n - 1 - k : k;
        cost += Math.hypot(from[k][0] - to[j][0], from[k][1] - to[j][1]);
      }
      if (cost / n < best.cost - 1e-6) best = { shift: s / n, back, cost: cost / n };
    }
  }
  return best;
}

/** Two matched shapes: the points of each, one to one, every corner of both among them. */
type Pair = { a: Shape; b: Shape; from: Point[]; to: Point[]; closed: boolean; still: boolean };

function pairUp(a: Shape, b: Shape, angle: number): Pair {
  const { shift, back } = fit(a.line, b.line, angle);
  const closed = a.line.closed && b.line.closed;
  const toB = (f: number) => (closed ? ((((back ? -f : f) + shift) % 1) + 1) % 1 : back ? 1 - f : f);
  const toA = (f: number) => (closed ? ((((back ? shift - f : f - shift)) % 1) + 1) % 1 : back ? 1 - f : f);
  const count = Math.max(24, Math.ceil(Math.max(a.line.length, b.line.length) / SPACING));
  const shares = [...Array.from({ length: count + 1 }, (_, k) => k / count), ...a.line.corners, ...b.line.corners.map(toA)];
  const sorted = [...new Set(shares.map((f) => Math.round(f * 1e5) / 1e5))].filter((f) => !closed || f < 1).sort((x, y) => x - y);
  const from = sorted.map((f) => along(a.line, f));
  const to = sorted.map((f) => turned(along(b.line, toB(f)), -angle));
  const still = !angle && from.every((p, k) => Math.hypot(p[0] - to[k][0], p[1] - to[k][1]) < 0.02);
  return { a, b, from, to, closed, still };
}

const middleOf = (points: readonly Point[]): Point => {
  const mid = (k: 0 | 1) => (Math.min(...points.map((p) => p[k])) + Math.max(...points.map((p) => p[k]))) / 2;
  return [mid(0), mid(1)];
};

/** A match this poor is none, if there's another: the part leaves, and the other one arrives. */
const TOO_FAR = 13;

/** Pairs of places in `a` and `b`: identical shapes first, then the nearest. */
function match(a: Shape[], b: Shape[], angle: number): { pairs: [number, number][]; cost: number } {
  const options: { i: number; j: number; cost: number }[] = [];
  a.forEach((p, i) =>
    b.forEach((q, j) => {
      const mask = p.layer === 'mask';
      if (mask !== (q.layer === 'mask') || (mask && (p.ink !== q.ink || p.fill !== q.fill))) return;
      let cost = fit(p.line, q.line, angle).cost;
      if (cost > 0.02) {
        cost += 9 * Number(p.line.closed !== q.line.closed) + 2 * Math.abs(p.fill - q.fill);
        // three bars into two: the outer ones stay a pair, by their order
        cost += 5 * Math.abs(i / Math.max(1, a.length - 1) - j / Math.max(1, b.length - 1));
      }
      options.push({ i, j, cost });
    }),
  );
  options.sort((x, y) => x.cost - y.cost);
  const [usedA, usedB] = [new Set<number>(), new Set<number>()];
  const pairs: [number, number][] = [];
  let cost = 0;
  for (const o of options) {
    // (one pair at least: something must carry the eye from the old icon to the new)
    if (usedA.has(o.i) || usedB.has(o.j) || (o.cost > TOO_FAR && pairs.length)) continue;
    usedA.add(o.i);
    usedB.add(o.j);
    pairs.push([o.i, o.j]);
    cost += fit(a[o.i].line, b[o.j].line, angle).cost;
  }
  return { pairs, cost: cost + 4 * (a.length + b.length - 2 * pairs.length) };
}

/** When a part with no match has left, and when one that arrives sets out. */
const GONE = 0.65;
const COMES = 0.3;
/** Rays, spokes and ticks swirl as they leave or arrive, when there are this many. */
const SWIRL_FROM = 4;

/** A shape partly there (`u`, 0 to 1): a line drawn out from the icon's middle, a closed shape at a smaller size. */
function partly(shape: Shape, u: number, angle: number): Shape {
  const { line } = shape;
  let { points, at, corners } = line;
  if (line.closed) {
    const [cx, cy] = middleOf(line.points);
    points = line.points.map(([x, y]) => [cx + (x - cx) * u, cy + (y - cy) * u] as const);
  } else {
    const [p, q] = [along(line, 0), along(line, 1)];
    const outward = Math.hypot(p[0] - 12, p[1] - 12) <= Math.hypot(q[0] - 12, q[1] - 12);
    const [f0, f1] = outward ? [0, u] : [1 - u, 1];
    const kept = (f: number) => f > f0 && f < f1;
    points = [along(line, f0), ...line.points.filter((_, k) => kept(line.at[k])), along(line, f1)];
    // where the points are, along the line that's left: a change can go on from it (`along` reads both lists)
    const share = (f: number) => (f - f0) / (f1 - f0);
    at = [0, ...line.at.filter(kept).map(share), 1];
    corners = [0, ...line.corners.filter(kept).map(share), 1];
  }
  // the round end of a line of no length is a dot: thin it away
  const width = shape.width * Math.min(1, u * 4);
  return { ...shape, width, line: { ...line, points: points.map((p) => turned(p, angle)), at, corners, length: line.length * u } };
}

/** From one set of shapes to another. */
function bend(a: Shape[], b: Shape[]): (u: number) => Shape[] {
  // turned as a whole, does one lie on the other (an arrow, a plus and a cross)? Then it turns
  const seen = (s: Shape[]) => s.filter((x) => x.layer !== 'mask');
  let angle = 0;
  const flat = match(seen(a), seen(b), 0);
  const straight = flat.cost;
  // a shape both have (a switch's track, a badge's circle) stays put, and so does the icon
  const anchored = flat.pairs.some(([i, j]) => seen(a)[i].line.closed && seen(b)[j].line.closed && fit(seen(a)[i].line, seen(b)[j].line, 0).cost < 0.05);
  let best = straight * 0.45;
  if (straight > 1 && !anchored) {
    for (const degrees of [45, -45, 90, -90, 135, -135, 180]) {
      const { cost } = match(seen(a), seen(b), (degrees * Math.PI) / 180);
      if (cost < best - 0.05) [best, angle] = [cost, (degrees * Math.PI) / 180];
    }
  }
  const find = (mask: boolean) => {
    const pick = (s: Shape[]) => s.map((x, i) => ({ x, i })).filter(({ x }) => (x.layer === 'mask') === mask);
    const [pa, pb] = [pick(a), pick(b)];
    return match(pa.map((p) => p.x), pb.map((p) => p.x), angle).pairs.map(([i, j]) => [pa[i].i, pb[j].i] as const);
  };
  const pairs = new Map([...find(false), ...find(true)].map(([i, j]) => [j, { i, pair: pairUp(a[i], b[j], angle) }]));
  const taken = new Set([...pairs.values()].map((p) => p.i));
  // a filled knob in one is a hole in the other (a switch): the two travel together, one fading into the other
  const swaps: { i: number; j: number; pair: Pair }[] = [];
  a.forEach((p, i) => {
    if (taken.has(i) || !p.fill || !p.line.closed) return;
    const j = b.findIndex((q, k) => !pairs.has(k) && !swaps.some((s) => s.j === k) && q.fill && q.line.closed && (p.layer === 'mask') !== (q.layer === 'mask') && Math.abs(q.line.length / p.line.length - 1) < 0.25);
    if (j >= 0) swaps.push({ i, j, pair: pairUp(p, b[j], angle) });
  });
  const leaving = a.filter((_, i) => !taken.has(i) && !swaps.some((s) => s.i === i));
  const arriving = b.filter((_, j) => !pairs.has(j) && !swaps.some((s) => s.j === j));
  const swirls = (list: Shape[]) => (!angle && list.filter((s) => s.layer !== 'mask' && !s.line.closed).length >= SWIRL_FROM ? Math.PI / 4 : 0);
  const [out, into] = [swirls(leaving), swirls(arriving)];

  return (u) => {
    const e = ease(u);
    // painted in the old icon's order for the first half and the new one's after: in a mask, what
    // comes later covers what came before
    const early = u < 0.5;
    const painted: { order: number; shape: Shape }[] = [];
    if (u < GONE) {
      for (const s of leaving) painted.push({ order: early ? a.indexOf(s) : -1, shape: partly(s, 1 - ease(u / GONE), angle * e + out * ease(u / GONE)) });
    }
    const there = (u - COMES) / (1 - COMES);
    b.forEach((shape, j) => {
      const found = pairs.get(j);
      if (!found) {
        const swap = swaps.find((s) => s.j === j);
        if (swap) {
          const { from, to } = swap.pair;
          const points = from.map((q, k) => turned([mix(q[0], to[k][0], e), mix(q[1], to[k][1], e)], angle * e));
          const line: Line = { points, at: points.map((_, k) => k / (points.length - 1)), corners: [], closed: true, length: shape.line.length };
          painted.push({ order: early ? swap.i : -1, shape: { ...a[swap.i], line, shown: 1 - ease(u * 2) } });
          painted.push({ order: early ? a.length + j : j, shape: { ...shape, line, shown: ease(u * 2 - 1) } });
          return;
        }
        if (there > 0) painted.push({ order: early ? a.length + j : j, shape: partly(shape, ease(there), angle * (e - 1) - into * (1 - ease(there))) });
        return;
      }
      const { a: p, from, to, closed, still } = found.pair;
      const points = still ? to : from.map((q, k) => turned([mix(q[0], to[k][0], e), mix(q[1], to[k][1], e)], angle * e));
      // the layer changes hands half way, when the gaps around a separate part are closed
      const now = early ? p : shape;
      painted.push({ order: early ? found.i : j, shape: {
        line: still ? shape.line : { points, at: points.map((_, k) => k / (points.length - 1)), corners: [], closed, length: 1 },
        layer: still && p.layer !== shape.layer ? 'under' : now.layer,
        fill: mix(p.fill, shape.fill, e),
        width: mix(p.width, shape.width, e),
        ink: shape.ink,
        tint: mix(p.tint, shape.tint, e),
        apart: now.apart,
        shown: mix(p.shown, shape.shown, e),
      } });
    });
    return painted.sort((x, y) => x.order - y.order).map((x) => x.shape);
  };
}

const n2 = (v: number) => Math.round(v * 100) / 100;
const pathOf = ({ points, closed }: Line) => 'M' + points.map(([x, y]) => `${n2(x)} ${n2(y)}`).join('L') + (closed ? 'z' : '');

/** Shapes as nodes, for any renderer. */
function nodesOf(shapes: Shape[], id: string, tone: string | undefined): IconNode[] {
  const path = (s: Shape): IconNode => ({
    tag: 'path',
    attrs: { d: pathOf(s.line), fill: s.fill > 0.01 ? s.ink : 'none', 'fill-opacity': n2(s.fill), stroke: s.width ? s.ink : 'none', 'stroke-width': n2(s.width), ...(s.shown < 1 ? { opacity: n2(s.shown) } : {}) },
  });
  const tint = (list: Shape[]): IconNode[] => {
    const tinted = list.filter((s) => s.tint > 0.01);
    if (!tinted.length) return [];
    const strength = n2((tone ? 1 : 0.2) * Math.max(...tinted.map((s) => s.tint)));
    // evenodd, so a hole stays clear while it moves
    const d = tinted.map((s) => pathOf({ ...s.line, closed: true })).join('');
    return [{ tag: 'path', attrs: { d, fill: tone ?? 'currentColor', 'fill-rule': 'evenodd', stroke: 'none', 'fill-opacity': strength } }];
  };
  const paint = (s: Shape) => [...(s.apart ? tint([s]) : []), path(s)];
  const cuts = shapes.filter((s) => s.layer === 'mask');
  const box = { x: -2, y: -2, width: 28, height: 28 };
  const under = shapes.filter((s) => s.layer === 'under');
  const nodes: IconNode[] = [];
  if (cuts.length) {
    nodes.push({ tag: 'mask', attrs: { id: id + 'm', maskUnits: 'userSpaceOnUse', ...box }, children: [{ tag: 'rect', attrs: { ...box, fill: '#fff', stroke: 'none' } }, ...cuts.map(path)] });
  }
  nodes.push({ tag: 'g', attrs: cuts.length ? { mask: `url(#${id}m)` } : {}, children: [...tint(shapes.filter((s) => !s.apart)), ...under.flatMap(paint)] });
  nodes.push(...shapes.filter((s) => s.layer === 'top').flatMap(paint));
  return nodes;
}

/** How full a look is: the water rises to the fuller one. */
const FULLNESS: Record<IconVariant, number> = { outline: 0, duotone: 1, solid: 2 };

const same = (a: Look, b: Look) => a.name === b.name && a.variant === b.variant && a.tone === b.tone;

export class Morph {
  private shapes?: (u: number) => Shape[];
  private water?: { name: string; below: Look; above: Look; from: number; to: number };
  private to: Look;

  /** `id` starts every mask's and clip's name: unique to this drawing. */
  constructor(private readonly id: string, from: Look, private readonly explicitStroke = false) {
    this.to = from;
  }

  /** Turns to another look. `u` is how far the change under way has come (0 to 1; 1 when none is). False when there's nothing to draw. */
  change(to: Look, u = 1): boolean {
    const from = this.to;
    if (same(from, to) || !iconParts(from.name) || !iconParts(to.name)) {
      this.to = to;
      return false;
    }
    const water = this.water;
    const shapes = u < 1 ? this.shapes?.(u) : undefined;
    this.to = to;
    this.water = this.shapes = undefined;
    if (from.name === to.name && !shapes) {
      const up = FULLNESS[to.variant] >= FULLNESS[from.variant];
      const [below, above] = up ? [to, from] : [from, to];
      // turned back half way: from the level it's at
      const back = water && u < 1 && same(water.below, below) && same(water.above, above);
      this.water = { name: to.name, below, above, from: back ? this.level(water, u) : up ? 0 : 1, to: up ? 1 : 0 };
    } else {
      this.shapes = bend(shapes ?? shapesOf(from), shapesOf(to));
    }
    return true;
  }

  /** How long the change under way takes, unless the icon says. */
  get duration(): number {
    return this.water ? WATER_DURATION : MORPH_DURATION;
  }

  private level = (w: { from: number; to: number }, u: number) => mix(w.from, w.to, flowing(u));

  /** What to draw at `u` (0 to 1). */
  at(u: number): IconNode[] {
    if (this.shapes) return nodesOf(this.shapes(u), this.id, this.to.tone);
    if (!this.water) return [];
    const { name, below, above } = this.water;
    const plan = (l: Look, suffix: string) => iconPlan(name, { id: this.id + suffix, variant: l.variant, tone: l.tone, explicitStroke: this.explicitStroke }) ?? [];
    return waterPlan(plan(below, 'd'), plan(above, 'e'), this.id, 1, this.level(this.water, u), u * 0.75);
  }
}

/** How long a change takes when nothing says (ms): long enough to follow, short enough for a button. Water needs a little more. */
const MORPH_DURATION = 520;
const WATER_DURATION = 700;
