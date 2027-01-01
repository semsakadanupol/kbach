/**
 * Path geometry. `scripts/meta.mts` uses all of it to write `meta.generated.ts` (what each part of
 * an icon is, and how long it is), and the tests use it to check that file is current. What ships
 * uses only `parsePath` and `sample`: morphShapes.ts to turn a shape into points, own.ts to find a
 * part's middle, fronts.ts to see how far a drawing reaches. The rest falls out of the bundles.
 *
 * Handles what the set is drawn with: M L H V C S Q T A Z, absolute or relative.
 */

type Point = [number, number];
type Segment =
  | { type: 'L'; from: Point; to: Point }
  | { type: 'C'; from: Point; c1: Point; c2: Point; to: Point }
  | { type: 'Q'; from: Point; c: Point; to: Point }
  | { type: 'A'; from: Point; rx: number; ry: number; rotation: number; large: boolean; sweep: boolean; to: Point };

/** One subpath: its segments, and whether it ends with Z. */
export type Subpath = { segments: Segment[]; closed: boolean; start: Point };

/** How many numbers each command takes. */
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

const isCommand = (token: string) => /[a-zA-Z]/.test(token);

/** The path's subpaths, every point absolute. */
export function parsePath(d: string): Subpath[] {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  const subpaths: Subpath[] = [];
  let current: Subpath | undefined;
  let pen: Point = [0, 0];
  let command = '';
  let next = 0;
  // what S and T go on from: the last curve's control point, when the command before was a curve too
  let lastControl: Point | undefined;
  let lastType = '';

  const open = (): Subpath => {
    const subpath: Subpath = { segments: [], closed: false, start: pen };
    subpaths.push(subpath);
    return subpath;
  };

  while (next < tokens.length) {
    if (isCommand(tokens[next])) command = tokens[next++];
    const type = command.toLowerCase();
    const isRelative = command === type;
    const [x, y] = pen;

    if (type === 'z') {
      if (current) {
        const { start, segments } = current;
        if (x !== start[0] || y !== start[1]) segments.push({ type: 'L', from: pen, to: start });
        current.closed = true;
        pen = start;
      }
      lastType = 'z';
      continue;
    }

    const args = tokens.slice(next, next + ARGS[type]).map(Number);
    next += ARGS[type];
    /** The point at `args[i]` and the one after it. */
    const point = (i: number): Point => (isRelative ? [x + args[i], y + args[i + 1]] : [args[i], args[i + 1]]);
    /** The last control point mirrored at the pen, after one of these commands. Else the pen itself. */
    const mirrored = (...after: string[]): Point =>
      lastControl && after.includes(lastType) ? [2 * x - lastControl[0], 2 * y - lastControl[1]] : pen;

    if (type === 'm') {
      pen = point(0);
      current = open();
      command = isRelative ? 'l' : 'L'; // more pairs after a move are lines
      lastType = 'm';
      continue;
    }

    const segment = ((): Segment => {
      const from = pen;
      switch (type) {
        case 'l':
          return { type: 'L', from, to: point(0) };
        case 'h':
          return { type: 'L', from, to: [isRelative ? x + args[0] : args[0], y] };
        case 'v':
          return { type: 'L', from, to: [x, isRelative ? y + args[0] : args[0]] };
        case 'c':
          return { type: 'C', from, c1: point(0), c2: point(2), to: point(4) };
        case 's':
          return { type: 'C', from, c1: mirrored('c', 's'), c2: point(0), to: point(2) };
        case 'q':
          return { type: 'Q', from, c: point(0), to: point(2) };
        case 't':
          return { type: 'Q', from, c: mirrored('q', 't'), to: point(0) };
        default: {
          const [rx, ry, rotation, large, sweep] = args;
          return {
            type: 'A',
            from,
            rx: Math.abs(rx),
            ry: Math.abs(ry),
            rotation,
            large: large !== 0,
            sweep: sweep !== 0,
            to: point(5),
          };
        }
      }
    })();

    current ??= open();
    current.segments.push(segment);
    lastControl = segment.type === 'C' ? segment.c2 : segment.type === 'Q' ? segment.c : undefined;
    lastType = type;
    pen = segment.to;
  }
  return subpaths;
}

/** Points added up, each by its share. */
const blend = (...parts: [share: number, point: Point][]): Point => [
  parts.reduce((sum, [share, [x]]) => sum + share * x, 0),
  parts.reduce((sum, [share, [, y]]) => sum + share * y, 0),
];

/** A point `t` (0 to 1) along a segment. */
function at(s: Segment, t: number): Point {
  const u = 1 - t;
  switch (s.type) {
    case 'L':
      return [s.from[0] + (s.to[0] - s.from[0]) * t, s.from[1] + (s.to[1] - s.from[1]) * t];
    case 'Q':
      return blend([u * u, s.from], [2 * u * t, s.c], [t * t, s.to]);
    case 'C':
      return blend([u * u * u, s.from], [3 * u * u * t, s.c1], [3 * u * t * t, s.c2], [t * t * t, s.to]);
    case 'A':
      return arcAt(s, t);
  }
}

/** The angle from one direction to another. */
const angleBetween = ([ux, uy]: Point, [vx, vy]: Point) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);

/** SVG's endpoint arc as a center, radii and angles (the SVG spec's appendix F.6.5, with its names). */
function arcAt(s: Extract<Segment, { type: 'A' }>, t: number): Point {
  const [x1, y1] = s.from;
  const [x2, y2] = s.to;
  let { rx, ry } = s;
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];

  const phi = (s.rotation * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x1 - x2) / 2;
  const dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy;
  const yp = -sin * dx + cos * dy;

  // radii too small to reach from end to end grow until they do
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }

  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  let k = Math.sqrt(Math.max(0, num / den));
  if (s.large === s.sweep) k = -k;
  const cxp = (k * rx * yp) / ry;
  const cyp = (-k * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;

  const start: Point = [(xp - cxp) / rx, (yp - cyp) / ry];
  const end: Point = [(-xp - cxp) / rx, (-yp - cyp) / ry];
  let delta = angleBetween(start, end);
  if (!s.sweep && delta > 0) delta -= 2 * Math.PI;
  if (s.sweep && delta < 0) delta += 2 * Math.PI;
  const theta = angleBetween([1, 0], start) + delta * t;
  const ex = rx * Math.cos(theta);
  const ey = ry * Math.sin(theta);
  return [cx + ex * cos - ey * sin, cy + ex * sin + ey * cos];
}

/** Points along a subpath: `steps` to a curve, `lineSteps` to a straight line. */
export function sample(sub: Subpath, steps = 48, lineSteps = 1): Point[] {
  const points: Point[] = [sub.start];
  for (const s of sub.segments) {
    const n = s.type === 'L' ? lineSteps : steps;
    for (let k = 1; k <= n; k++) points.push(at(s, k / n));
  }
  return points;
}

/** A subpath's length, near enough for a dash to cover it. */
export function subpathLength(sub: Subpath): number {
  let length = 0;
  for (const s of sub.segments) {
    const n = s.type === 'L' ? 1 : 256;
    let prev = s.from;
    for (let k = 1; k <= n; k++) {
      const p = at(s, k / n);
      length += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      prev = p;
    }
  }
  return length;
}

/** Even-odd: is the point inside the polygon? */
function inside([px, py]: Point, poly: Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const crossesHeight = yi > py !== yj > py;
    if (crossesHeight && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

function area(poly: Point[]): number {
  let twice = 0;
  poly.forEach(([x, y], i) => {
    const [nextX, nextY] = poly[(i + 1) % poly.length];
    twice += x * nextY - nextX * y;
  });
  return Math.abs(twice) / 2;
}

/**
 * A subpath is closed with Z, or when it ends where it started (a circle drawn as two arcs). A dot
 * drawn as a line a hundredth long (`h.01`) is not: it has no inside.
 */
export const isClosed = (sub: Subpath) => {
  if (subpathLength(sub) < 0.5) return false;
  const points = sample(sub, 4);
  const [ex, ey] = points[points.length - 1];
  return sub.closed || (sub.segments.length > 0 && Math.hypot(ex - sub.start[0], ey - sub.start[1]) < 0.01);
};

/**
 * What each subpath is, for the solid and duotone looks, one letter each:
 *
 *   b  a body: a closed shape inside no other. Solid fills it; duotone tints it
 *   h  a hole: a closed shape inside a body (a gear's middle, a target's rings)
 *   c  a cut: a line inside a body (a check in a circle, the hands of a clock). Solid cuts it out
 *   l  a line: anything else (an arrow's shaft, a bell's clapper). Drawn as it is
 *
 * Two more are never guessed, only set in kindOverrides.ts, for a part that sits on top of others:
 *
 *   s  a separate line (the slash of bell-off): every look clears a gap around it, then draws it
 *   p  a separate piece (a truck's wheel, a gift's lid): the same, and solid fills it
 *
 * "Inside" means nearly all of its points are within the bigger shape's outline, so a line that
 * ends on the outline (a calendar's header) still counts. A closed part too small to leave a hole
 * of its own (a dot) is a cut.
 */
export function classify(d: string): string {
  const subs = parsePath(d);
  // (lines sampled along their length, not just their ends, so one ending on an outline counts)
  const polys = subs.map((s) => sample(s, 48, 16));
  const closed = subs.map(isClosed);
  const areas = polys.map(area);
  return subs
    .map((_, i) => {
      const within = polys.some((poly, j) => {
        if (j === i || !closed[j] || areas[j] <= areas[i]) return false;
        const pts = polys[i];
        const hits = pts.filter((p) => inside(p, poly)).length;
        return hits / pts.length >= 0.85;
      });
      if (within) return closed[i] && areas[i] > 8 ? 'h' : 'c';
      return closed[i] ? 'b' : 'l';
    })
    .join('');
}

/**
 * The job of each part of an icon in the solid look, one letter each. `solidJobs` works them out;
 * solid.ts names the few it can't know. solidPlan.ts draws them.
 *
 *   F  fill: a body, filled to its outline's outer edge
 *   P  piece: a body on top of the others (a wheel, a lid), with a gap around it
 *   L  line: drawn as it is
 *   S  slash: a line on top of the others, with a gap around it
 *   D  divider: a line that splits a body. A gap, run right through the edge it reaches
 *   N  note: a line or dot with room around it (a check, a clock's hands). Cut out, the edge kept,
 *      but where one end reaches it (a beetle's back): open there
 *   H  hole: a small closed shape, cut out whole, its line too (a map pin's)
 *   E  ring: a big closed shape. Its line is cut out and its middle stays filled (a lens)
 *   W  window: its inside is left clear and its line drawn (a page, a car's glass)
 *   O  left out
 */
export const SOLID_JOBS = 'FPLSDNHEWO';

/** How wide a filled middle must be for a ring: under this, the ring is a hole. */
const RING_MIDDLE = 4;
/** An end this near a line touches it (half a stroke, and a little). */
const TOUCH = 0.85;
/** How far a divider runs past the middle of the edge it reaches: through its other half, and slantwise too. */
const RUN = 1.3;

/** How far a point is from a line. */
function distanceTo(line: Point[], [px, py]: Point): number {
  let nearest = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1];
    const [bx, by] = line[i];
    const dx = bx - ax;
    const dy = by - ay;
    const share = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1);
    const t = Math.max(0, Math.min(1, share));
    nearest = Math.min(nearest, Math.hypot(px - ax - t * dx, py - ay - t * dy));
  }
  return nearest;
}

/**
 * Whether `way` leaves `p` at about a right angle to the edge there, with the edge going on both
 * ways far enough to round a corner on it.
 */
function leavesStraight(p: Point, way: Point, edge: Point[]): boolean {
  const length = Math.hypot(way[0], way[1]) || 1;
  const [ux, uy] = [way[0] / length, way[1] / length];
  const beside = [-1.6, 1.6].map((by): Point => [p[0] - uy * by, p[1] + ux * by]);
  return distanceTo(edge, p) < 0.3 && beside.every((spot) => distanceTo(edge, spot) < 0.35);
}

/** The narrower of a shape's width and height. */
function narrowSide(poly: Point[]): number {
  const extent = (axis: 0 | 1) => {
    const values = poly.map((p) => p[axis]);
    return Math.max(...values) - Math.min(...values);
  };
  return Math.min(extent(0), extent(1));
}

const text = (value: number) => String(Math.round(value * 100) / 100);
const spot = (x: number, y: number) => `${text(x)} ${text(y)}`;

/**
 * What `npm run meta` writes for solid: each part's job, and `through`, short lines that carry the
 * cuts on through the edges they reach, each with its part ('' for none), so a cut that moves takes
 * its ends along.
 */
export function solidJobs(
  d: string,
  kinds: string,
  override?: string,
  drawn: Readonly<Record<number, string>> = {},
): { jobs: string; through: string[] } {
  // (a part drawn again for solid may hold more shapes: its first one stands for it)
  const parts = splitPath(d).map((part, i) => parsePath(drawn[i] ?? part)[0]);
  const polys = parts.map((part) => sample(part, 48, 16));
  const ends = polys.map((poly): [Point, Point] => [poly[0], poly[poly.length - 1]]);
  const named = (i: number) => (override && override[i] !== '.' ? override[i] : undefined);

  const everyPart = parts.map((_, i) => i);
  const bodies = everyPart.filter((i) => {
    const job = named(i) ?? { b: 'F', p: 'P' }[kinds[i]] ?? '';
    return job === 'F' || job === 'P';
  });
  /** Whether a point of part `own` touches one of the others. */
  const touches = (p: Point, own: number, others: number[]) =>
    others.some((i) => i !== own && distanceTo(polys[i], p) < TOUCH);

  const jobOf = (i: number): string => {
    switch (kinds[i]) {
      case 'b':
        // (a dot on its own is a line's end, not a shape)
        return narrowSide(polys[i]) < 2 ? 'L' : 'F';
      case 'p':
        return 'P';
      case 's':
        return 'S';
      case 'l':
        return 'L';
    }
    if (!bodies.length) return 'L';
    if (kinds[i] === 'h') return narrowSide(polys[i]) - 1.5 >= RING_MIDDLE ? 'E' : 'H';
    if (isClosed(parts[i])) return 'H';
    const splitsBody =
      subpathLength(parts[i]) > 0.5 &&
      ends[i].some((end) => touches(end, i, bodies)) &&
      ends[i].every((end) => touches(end, i, everyPart));
    return splitsBody ? 'D' : 'N';
  };
  const jobs = [...kinds].map((_, i) => named(i) ?? jobOf(i)).join('');

  /** From `end`, on in the direction the line has there. */
  const throughEdge = (i: number, end: Point, line: Point[]): string => {
    const before = [...line].reverse().find((p) => Math.hypot(p[0] - end[0], p[1] - end[1]) > 0.15) ?? line[0];
    const [dx, dy] = [end[0] - before[0], end[1] - before[1]];
    const length = Math.hypot(dx, dy) || 1;
    const way: Point = [(dx / length) * RUN, (dy / length) * RUN];
    // straight through the edge, the gap's mouth can be rounded (an absolute L says so); slantwise it can't
    const isStraight = bodies.some((body) => body !== i && leavesStraight(end, way, polys[body]));
    const exit = isStraight ? `L${spot(end[0] + way[0], end[1] + way[1])}` : `l${spot(...way)}`;
    return `M${spot(...end)}${exit}`;
  };

  /** An opening (a doorway): cleared past the edge it stands on, or a hairline is left there. */
  const throughFloor = (i: number): string => {
    const [a, b] = ends[i];
    const top = polys[i][Math.floor(polys[i].length / 2)];
    const [dx, dy] = [(a[0] + b[0]) / 2 - top[0], (a[1] + b[1]) / 2 - top[1]];
    const run = RUN / (Math.hypot(dx, dy) || 1);
    const [wayX, wayY] = [dx * run, dy * run];
    return `M${spot(...a)}l${spot(wayX, wayY)}L${spot(b[0] + wayX, b[1] + wayY)}L${spot(...b)}`;
  };

  const through = parts.map((part, i) => {
    if (isClosed(part)) return '';
    if (jobs[i] === 'H') return throughFloor(i);
    if (jobs[i] !== 'D' && jobs[i] !== 'N') return '';
    const [start, end] = ends[i];
    return [
      touches(start, i, bodies) ? throughEdge(i, start, [...polys[i]].reverse()) : '',
      touches(end, i, bodies) ? throughEdge(i, end, polys[i]) : '',
    ].join('');
  });
  return { jobs, through };
}

/** The subpaths of a `d` string, as strings: the set starts each one with an absolute M. */
export const splitPath = (d: string) => d.split(/(?=M)/);

/** A part's length, rounded up, with room to spare: a dash this long covers it. */
export function partLength(part: string): number {
  const length = parsePath(part).reduce((sum, subpath) => sum + subpathLength(subpath), 0);
  return Math.ceil(length * 10) / 10 + 0.5;
}

/** What is written for one icon. */
export type IconMeta = { kinds: string; lengths: number[]; jobs: string; through: string[] };

/**
 * What `npm run meta` writes for each icon, worked out from its path: the kinds (`classify`, or
 * the override), the solid look's jobs, and each part's length. paths.test.ts compares it with
 * meta.generated.ts.
 */
export function iconMeta(
  paths: Record<string, string>,
  overrides: Record<string, string | undefined>,
  solids: Record<string, string | undefined> = {},
  drawn: Record<string, Readonly<Record<number, string>> | undefined> = {},
) {
  const meta: Record<string, IconMeta> = {};
  for (const [name, d] of Object.entries(paths)) {
    const parts = splitPath(d);
    const override = overrides[name];
    const solid = solids[name];
    if (override) checkLetters('kindOverrides.ts', name, override, parts.length, 'bhclsp');
    if (solid) checkLetters('solid.ts', name, solid, parts.length, '.' + SOLID_JOBS);

    const kinds = override ?? classify(d);
    meta[name] = { kinds, ...solidJobs(d, kinds, solid, drawn[name]), lengths: parts.map(partLength) };
  }
  return meta;
}

/** An override needs one known letter for each part. */
function checkLetters(file: string, name: string, letters: string, parts: number, allowed: string): void {
  const isValid = letters.length === parts && [...letters].every((letter) => allowed.includes(letter));
  if (isValid) return;
  const choices = [...allowed].join(' ');
  throw new Error(`${file}: ${name} has ${parts} parts, so it needs ${parts} of ${choices}, not '${letters}'`);
}
