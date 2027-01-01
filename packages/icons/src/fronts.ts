import { parsePath, sample } from './geometry';
import { ICON_PATHS, type IconName } from './paths';

/**
 * How a color makes its way into an icon (`fill`, `draw` on a filled look, and a change of look):
 * the kinds of front there are. fills.ts picks one for each icon; water.ts draws it.
 */

type Spot = readonly [x: number, y: number];

/** The edge of a front that moves one way. Only `water` and `flame` run along it too. */
export type Edge = 'flat' | 'water' | 'flame' | 'bulge' | 'point' | 'zig' | 'pixel' | 'drip';
/** What a bloom grows as. A number is a shape of that many sides. */
export type BloomShape = number | 'circle' | 'star' | 'spark' | 'rays' | 'heart' | 'petals' | 'swirl' | 'sweep' | 'sweep-back';
export type Side = 'bottom' | 'top' | 'left' | 'right';

export type Fill = (
  | { kind: 'go'; toward: Spot; edge: Edge }
  | { kind: 'bloom'; shape: BloomShape; at?: Spot; turn: number; inward?: boolean }
  | { kind: 'fan'; side: Side; back?: boolean }
  | { kind: 'open'; angle: number; at?: Spot }
) & {
  /** It comes in this many moves, with a rest after each: a bar, a layer, a line at a time. */
  steps?: number;
};

/** An edge that crosses the icon toward (x, y), y down. */
export const go = (x: number, y: number, edge: Edge = 'flat', steps?: number): Fill => ({ kind: 'go', toward: [x, y], edge, steps });
/** A shape that grows from a spot (the icon's middle), turning by `turn` degrees on its way. */
export const bloom = (shape: BloomShape = 'circle', at?: Spot, turn = 0, steps?: number): Fill => ({ kind: 'bloom', shape, at, turn, steps });
/** The same backwards: from the icon's edges in to the spot. */
export const closeIn = (shape: BloomShape = 'circle', at?: Spot, turn = 0): Fill => ({ kind: 'bloom', shape, at, turn, inward: true });
/** A straight edge that turns about the middle of one side, as a gauge's needle does. `back` the other way round. */
export const fan = (side: Side, back?: boolean): Fill => ({ kind: 'fan', side, back });
/** A slit through a spot that opens to both sides: at 0 a book from its spine, at 90 an eye. */
export const open = (angle: number, at?: Spot): Fill => ({ kind: 'open', angle, at });

// ── Numbers that follow the level ───────────────────────────────────────────

/**
 * A number that depends on the level (0 empty, 1 full), on how far the waves have run (0 to 1) and
 * on the level squared, which lets a front start slowly or end slowly.
 */
type Value = readonly [base: number, perLevel: number, perFlow?: number, perSquare?: number];
/** One step of a front's place. A scale of one number is the same both ways. */
type Step =
  | { do: 'translate'; x: Value; y: Value }
  | { do: 'rotate'; angle: Value }
  | { do: 'scale'; by: Value; onlyX?: boolean };

const fixed = (value: number): Value => [value, 0];
const valueAt = ([base, perLevel, perFlow = 0, perSquare = 0]: Value, level: number, flow: number) =>
  base + perLevel * level + perFlow * flow + perSquare * level * level;
const times = ([base, perLevel, perFlow = 0, perSquare = 0]: Value, by: number): Value => [base * by, perLevel * by, perFlow * by, perSquare * by];
/** From one number to another, with `half` at level 0.5. */
const through = (from: number, half: number, to: number): Value => [from, 4 * half - 3 * from - to, 0, 2 * (from + to) - 4 * half];
const r5 = (value: number) => Math.round(value * 1e5) / 1e5 || 0;
const r6 = (value: number) => Math.round(value * 1e6) / 1e6 || 0;
/** Seven figures: a shape a few hundredths of a unit wide still lands where it should. */
const precise = (value: number) => (Math.abs(value) < 1e-9 ? 0 : Number(value.toPrecision(7)));

const multiply = (m: number[], n: number[]) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** The place of a front as a matrix, or with `undone` the one that takes it back. */
function matrixOf(steps: readonly Step[], level: number, flow: number, undone: boolean): number[] {
  const matrices = steps.map((step) => {
    const sign = undone ? -1 : 1;
    if (step.do === 'translate') return [1, 0, 0, 1, sign * valueAt(step.x, level, flow), sign * valueAt(step.y, level, flow)];
    if (step.do === 'rotate') {
      const angle = (sign * valueAt(step.angle, level, flow) * Math.PI) / 180;
      return [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0];
    }
    const by = valueAt(step.by, level, flow) ** sign;
    return [by, 0, 0, step.onlyX ? 1 : by, 0, 0];
  });
  return (undone ? matrices.reverse() : matrices).reduce(multiply).map(precise);
}

/**
 * The same as CSS, from `--kb-level` and `--kb-flow` on the svg. `rest` is the level without them.
 * Distances are shares of the 24 box: on a zoomed page Safari zooms a length in px a second time.
 */
function cssOf(steps: readonly Step[], rest: number, undone: boolean): string {
  const css = (value: Value, unit = ''): string => {
    const [base, perLevel, perFlow = 0, perSquare = 0] = (undone && unit ? times(value, -1) : value).map((part = 0) => r6(part));
    if (!perLevel && !perFlow && !perSquare) return base + unit;
    const terms = [`${base}${unit}`];
    if (perLevel) terms.push(`var(--kb-level,${rest})*${perLevel}${unit}`);
    if (perSquare) terms.push(`var(--kb-level,${rest})*var(--kb-level,${rest})*${perSquare}${unit}`);
    if (perFlow) terms.push(`var(--kb-flow,0)*${perFlow}${unit}`);
    return `calc(${terms.join(' + ')})`;
  };
  const functions = steps.map((step) => {
    if (step.do === 'translate') return `translate(${css(times(step.x, 100 / 24), '%')},${css(times(step.y, 100 / 24), '%')})`;
    if (step.do === 'rotate') return `rotate(${css(step.angle, 'deg')})`;
    const by = undone ? `calc(1/${css(step.by)})` : css(step.by);
    return step.onlyX ? `scale(${by},1)` : `scale(${by})`;
  });
  return (undone ? functions.reverse() : functions).join(' ');
}

// ── A front, ready to draw ──────────────────────────────────────────────────

/** Something that moves: its place at any moment, and the place that undoes it. */
export type Place = {
  at: (level: number, flow: number) => number[];
  undoneAt: (level: number, flow: number) => number[];
  css: (rest: number) => string;
  undoneCss: (rest: number) => string;
};

export type Front = {
  /** The side the color has reached, the other side, and the color's side a little ahead. */
  reached: string;
  beyond: string;
  place: Place;
  ahead: Place;
  /** Only for an edge: the same path, further on. */
  aheadPath?: string;
  steps: number;
};

const placeOf = (steps: readonly Step[]): Place => ({
  at: (level, flow) => matrixOf(steps, level, flow, false),
  undoneAt: (level, flow) => matrixOf(steps, level, flow, true),
  css: (rest) => cssOf(steps, rest, false),
  undoneCss: (rest) => cssOf(steps, rest, true),
});

/** What the lines reach past a part's own path, and a little room. */
const PAD = 1.2;
/** How far ahead the paler edge runs. */
const LEAD = 1.6;
/** Past the box whatever happens. */
const FAR = 64;
/** How far the waves run in one round: whole waves of every kind, so a loop has no seam. */
const FLOW = 24;

/** An icon as points: along its lines, and all over what they go round. */
type Drawing = { outline: readonly Spot[]; inside: readonly Spot[] };

/**
 * Where a front must be at level 0.5 to have reached half of what is inside, from how far it must go
 * for each point. Kept near the middle, or it would stop, or turn back, on its way.
 */
function halfway(needed: number[], from: number, to: number): number {
  const middle = needed.sort((a, b) => a - b)[needed.length >> 1];
  const travel = to - from;
  return Math.min(from + travel * 0.72, Math.max(from + travel * 0.28, middle ?? from + travel / 2));
}

// ── go: an edge that crosses ────────────────────────────────────────────────

/** An edge's shape over its width, as [along, ahead] points; with three, a curve (its control point in the middle). */
type Profile = { height: number; flows?: boolean; d: (at: (along: number, ahead: number) => string, middle: number, half: number) => string };

/** The same piece again and again along the edge. */
const repeated = (period: number, piece: (from: number) => string): string => {
  let d = '';
  for (let from = -FAR + 4; from < FAR; from += period) d += piece(from);
  return d;
};

const PROFILES: Record<Edge, Profile> = {
  flat: { height: 0, d: () => '' },
  water: {
    height: 1,
    flows: true,
    d: (at) => repeated(12, (x) => `Q${at(x + 3, 2)} ${at(x + 6, 0)}Q${at(x + 9, -2)} ${at(x + 12, 0)}`),
  },
  flame: {
    height: 5,
    flows: true,
    d: (at) => repeated(6, (x) => `Q${at(x + 2.6, 0.4)} ${at(x + 2.2, 5)}Q${at(x + 5.6, 2.6)} ${at(x + 6, 0)}`),
  },
  bulge: { height: 4, d: (at, middle, half) => `L${at(middle - half, 0)}Q${at(middle, 8)} ${at(middle + half, 0)}` },
  point: { height: 7, d: (at, middle, half) => `L${at(middle - half, 0)}L${at(middle, 7)}L${at(middle + half, 0)}` },
  zig: { height: 3, d: (at) => repeated(4, (x) => `L${at(x + 2, 3)}L${at(x + 4, 0)}`) },
  pixel: {
    height: 4.5,
    d: (at) =>
      repeated(12, (x) =>
        [1.5, 4.5, 0, 3].map((ahead, i) => `L${at(x + i * 3, ahead)}L${at(x + i * 3 + 3, ahead)}`).join(''),
      ),
  },
  drip: {
    height: 5,
    d: (at) =>
      repeated(12, (x) =>
        [3, 1.2, 5, 2].map((ahead, i) => `Q${at(x + i * 3 + 1.5, 2 * ahead)} ${at(x + i * 3 + 3, 0)}`).join(''),
      ),
  },
};

function edgeFront({ toward, edge, steps }: Extract<Fill, { kind: 'go' }>, { outline, inside }: Drawing): Omit<Front, 'steps'> {
  const length = Math.hypot(...toward);
  const [nx, ny] = [toward[0] / length, toward[1] / length];
  const range = (x: number, y: number) => {
    const along = outline.map((p) => p[0] * x + p[1] * y);
    return [Math.min(...along) - PAD, Math.max(...along) + PAD];
  };
  const [first, last] = range(nx, ny);
  const [left, right] = range(-ny, nx);
  const { height, flows, d } = PROFILES[edge];

  // before it starts, its furthest point and the paler edge are still outside the icon
  const start = first - height - LEAD;
  const travel = last + (flows ? height : 0) - start;
  // (a part at a time goes by even steps)
  const half = steps ? travel / 2 : halfway(inside.map(([x, y]) => x * nx + y * ny - height / 2 - start), 0, travel);
  const moved = through(0, half, travel);
  const along = (by: number, flowed: number): Value => {
    const [base, perLevel, , perSquare] = times(moved, by);
    return [base, perLevel, flowed, perSquare];
  };

  const path = (side: 1 | -1, lead = 0) => {
    const at = (along: number, ahead: number) => {
      const u = start + lead + ahead;
      return `${r5(nx * u - ny * along)} ${r5(ny * u + nx * along)}`;
    };
    const shape = d(at, (left + right) / 2, (right - left) / 2);
    return `M${at(-FAR + 4, 0)}${shape}L${at(FAR, 0)}L${at(FAR, -side * 2 * FAR)}L${at(-FAR + 4, -side * 2 * FAR)}z`;
  };
  const flow = flows ? FLOW : 0;
  // (they run backwards along it, from a path that starts further on)
  const place = placeOf([
    { do: 'translate', x: along(nx, ny * flow), y: along(ny, -nx * flow) },
  ]);
  return { reached: path(1), beyond: path(-1), aheadPath: path(1, LEAD), place, ahead: place };
}

// ── bloom: a shape that grows ───────────────────────────────────────────────

const polar = (radius: number, degrees: number) => {
  const angle = ((degrees - 90) * Math.PI) / 180;
  return `${r5(radius * Math.cos(angle))} ${r5(radius * Math.sin(angle))}`;
};
/** A pointed shape: its tips, and how deep it goes in between. Clockwise, from the top. */
const pointed = (tips: number, outer: number, inner = 1): string =>
  `M${Array.from({ length: tips }, (_, i) => `${polar(outer, (360 / tips) * i)}L${polar(inner, (360 / tips) * (i + 0.5))}`).join('L')}z`;
/** A wheel of blades, each drawn out to a tip behind. */
const swirl = (blades: number, outer: number): string => {
  const turn = 360 / blades;
  const blade = (i: number) => `Q${polar(outer * 0.72, turn * (i + 0.45))} ${polar(outer, turn * (i + 1))}L${polar(1, turn * (i + 1))}`;
  return `M${polar(1, 0)}${Array.from({ length: blades }, (_, i) => blade(i)).join('')}z`;
};

/**
 * A clock's hand going round, from the top. A part of the way round (`turned`, 0 to 1) is as far out
 * as 1 / turned², so at a quarter of its full size the shape has passed the edge for half a turn.
 */
const SWEEP_START = 60;
const sweep = (direction: 1 | -1): string => {
  const points = Array.from({ length: 72 }, (_, i) => (i + 1) / 72).map((turned) =>
    polar(Math.min(SWEEP_START, 1 / turned ** 2), direction * 360 * turned),
  );
  const first = polar(SWEEP_START, 0);
  return `M0 0L${(direction === 1 ? [first, ...points] : [...points.reverse(), first]).join('L')}z`;
};

/** Each holds a circle of radius 1 about its middle, and is drawn clockwise. */
function bloomPath(shape: BloomShape): string {
  if (typeof shape === 'number') {
    const corner = 1 / Math.cos(Math.PI / shape);
    return `M${Array.from({ length: shape }, (_, i) => polar(corner, (360 / shape) * i)).join('L')}z`;
  }
  switch (shape) {
    case 'circle':
      return 'M-1 0A1 1 0 0 1 1 0A1 1 0 0 1-1 0z';
    case 'star':
      return pointed(5, 2.5);
    case 'spark':
      return pointed(4, 4.2, 1.42);
    case 'rays':
      return pointed(8, 1.9);
    case 'heart':
      return 'M0 1.75C-.9 1.1-1.9.4-1.9-.5C-1.9-1.9-.5-2.1 0-1.05C.5-2.1 1.9-1.9 1.9-.5C1.9.4.9 1.1 0 1.75z';
    case 'petals': {
      const petal = (i: number) => `A.85 .85 0 0 1 ${polar(1.1, 72 * (i + 1))}`;
      return `M${polar(1.1, 0)}${[0, 1, 2, 3, 4].map(petal).join('')}z`;
    }
    case 'swirl':
      return swirl(3, 2.4);
    case 'sweep':
      return sweep(1);
    case 'sweep-back':
      return sweep(-1);
  }
}

/** Nothing of it shows, and it can still be undone. */
const TINY = 0.002;
/** Everything around a shape, at its smallest: drawn the other way round, so the shape is a hole in it. */
const AROUND = 20000;
const around = (shape: string) => `M${-AROUND} ${-AROUND}V${AROUND}H${AROUND}V${-AROUND}z${shape}`;

/** A size that grows with the level, or shrinks. The paler edge is a little further on. */
function sizes(half: number, full: number, inward = false): { size: Value; ahead: Value } {
  return inward
    ? { size: through(full, half, TINY), ahead: through(full * 0.88, half * 0.88, TINY) }
    : { size: through(TINY, half, full), ahead: through(TINY, half * 1.12, full * 1.12) };
}

/**
 * How large a shape must be to hold half of the drawing, and all of it. Measured along the ray to
 * each point, so a star in a star-shaped icon isn't full long before the end.
 */
function sizesToHold({ outline, inside }: Drawing, [cx, cy]: Spot, shape: string): [half: number, full: number] {
  const border = parsePath(shape).flatMap((sub): Spot[] => sample(sub, 12));
  /** How far the shape reaches toward (dx, dy), a direction of length 1. */
  const reachToward = (dx: number, dy: number) => {
    let nearest = Infinity;
    border.forEach(([ax, ay], i) => {
      const [bx, by] = border[(i + 1) % border.length];
      const [ex, ey] = [bx - ax, by - ay];
      const across = dx * ey - dy * ex;
      if (Math.abs(across) < 1e-9) return;
      const distance = (ax * ey - ay * ex) / across;
      const along = (ax * dy - ay * dx) / across;
      if (distance > 0 && along >= -1e-6 && along <= 1 + 1e-6) nearest = Math.min(nearest, distance);
    });
    return Number.isFinite(nearest) ? nearest : 1;
  };
  // the lines are wide: a narrow tip must hold both their sides
  const around: Spot[] = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [PAD * Math.cos((i * Math.PI) / 4), PAD * Math.sin((i * Math.PI) / 4)]);
  const needed = (x: number, y: number) => {
    const distance = Math.hypot(x - cx, y - cy);
    return distance < 0.01 ? 0 : distance / reachToward((x - cx) / distance, (y - cy) / distance);
  };
  const full = Math.max(...outline.flatMap(([x, y]) => around.map(([ox, oy]) => needed(x + ox, y + oy)))) * 1.04;
  return [halfway(inside.map(([x, y]) => needed(x, y)), 0, full), full];
}

const moveTo = ([x, y]: Spot): Step => ({ do: 'translate', x: fixed(x), y: fixed(y) });

function bloomFront({ shape, at, turn, inward, steps }: Extract<Fill, { kind: 'bloom' }>, drawing: Drawing): Omit<Front, 'steps'> {
  const center = at ?? middleOf(drawing.outline);
  const path = bloomPath(shape);
  const [half, full] = sizesToHold(drawing, center, path);
  const isSweep = shape === 'sweep' || shape === 'sweep-back';
  const { size, ahead } = sizes(isSweep ? full / 4 : steps ? full / 2 : half, full, inward);
  // (turned back at first, so that it lies straight when it holds the whole icon)
  const angle: Value = inward ? [0, turn] : [-turn, turn];
  const grown = (by: Value) => placeOf([moveTo(center), { do: 'rotate', angle }, { do: 'scale', by }]);
  const [reached, beyond] = inward ? [around(path), path] : [path, around(path)];
  return { reached, beyond, place: grown(size), ahead: grown(ahead) };
}

// ── open: a slit ────────────────────────────────────────────────────────────

const SLIT = `M-1 ${-FAR}H1V${FAR}H-1z`;
const BESIDE_SLIT = `M1 ${-FAR}H${AROUND}V${FAR}H1zM${-AROUND} ${-FAR}H-1V${FAR}H${-AROUND}z`;

function slitFront({ angle, at }: Extract<Fill, { kind: 'open' }>, { outline, inside }: Drawing): Omit<Front, 'steps'> {
  const center = at ?? middleOf(outline);
  const radians = (angle * Math.PI) / 180;
  const away = ([x, y]: Spot) => Math.abs((x - center[0]) * Math.cos(radians) + (y - center[1]) * Math.sin(radians));
  const full = Math.max(...outline.map(away)) + PAD;
  const { size, ahead } = sizes(halfway(inside.map(away), 0, full), full);
  const opened = (by: Value) => placeOf([moveTo(center), { do: 'rotate', angle: fixed(angle) }, { do: 'scale', by, onlyX: true }]);
  return { reached: SLIT, beyond: BESIDE_SLIT, place: opened(size), ahead: opened(ahead) };
}

// ── fan: an edge that turns ─────────────────────────────────────────────────

function fanFront({ side, back }: Extract<Fill, { kind: 'fan' }>, { outline }: Drawing): Omit<Front, 'steps'> {
  const [x, y] = middleOf(outline);
  const { left, right, top, bottom } = boxOf(outline);
  const pivots: Record<Side, [Spot, number]> = {
    bottom: [[x, bottom + PAD], 0],
    left: [[left - PAD, y], 90],
    top: [[x, top - PAD], 180],
    right: [[right + PAD, y], 270],
  };
  const [pivot, from] = pivots[side];
  const direction = back ? -1 : 1;
  const turned = (lead: number) => placeOf([moveTo(pivot), { do: 'rotate', angle: [from + direction * lead, direction * 180] }]);
  return {
    reached: `M${-FAR} 0H${FAR}V${FAR}H${-FAR}z`,
    beyond: `M${-FAR} 0H${FAR}V${-FAR}H${-FAR}z`,
    place: turned(0),
    ahead: turned(7),
  };
}

// ── An icon's own ───────────────────────────────────────────────────────────

function boxOf(outline: readonly Spot[]) {
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

function middleOf(outline: readonly Spot[]): Spot {
  const { left, right, top, bottom } = boxOf(outline);
  return [(left + right) / 2, (top + bottom) / 2];
}

function drawingOf(name: IconName): Drawing {
  const lines = parsePath(ICON_PATHS[name]).map((sub): Spot[] => sample(sub, 12, 8));
  const isInside = (x: number, y: number) =>
    lines.some((line) => {
      let odd = false;
      line.forEach(([ax, ay], i) => {
        const [bx, by] = line[(i + 1) % line.length];
        if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay)) odd = !odd;
      });
      return odd;
    });
  const inside: Spot[] = [];
  for (let x = 0.5; x < 24; x++) for (let y = 0.5; y < 24; y++) if (isInside(x, y)) inside.push([x, y]);
  return { outline: lines.flat(), inside };
}

/** Works a fill out for one icon: where it starts and ends, and how fast, depends on the drawing. */
export function frontOf(name: IconName, fill: Fill): Front {
  const drawing = drawingOf(name);
  const front =
    fill.kind === 'go' ? edgeFront(fill, drawing)
    : fill.kind === 'bloom' ? bloomFront(fill, drawing)
    : fill.kind === 'open' ? slitFront(fill, drawing)
    : fanFront(fill, drawing);
  return { ...front, steps: fill.steps ?? 1 };
}
