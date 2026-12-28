/**
 * Path geometry. `scripts/meta.mts` uses all of it to write `meta.generated.ts` (what each part of
 * an icon is, and how long it is), and the tests use it to check that file is current. What ships
 * uses only `parsePath` and `sample`: morph.ts to turn a shape into points, own.ts to find a
 * part's middle. The rest falls out of the bundles.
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

const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** The path's subpaths, every point absolute. */
export function parsePath(d: string): Subpath[] {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  const subpaths: Subpath[] = [];
  let current: Subpath | undefined;
  let x = 0, y = 0;
  let cmd = '';
  let lastControl: Point | undefined; // for S and T
  let lastType = '';
  let i = 0;
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const lower = cmd.toLowerCase();
    const rel = cmd === lower;
    if (lower === 'z') {
      if (current) {
        if (x !== current.start[0] || y !== current.start[1]) current.segments.push({ type: 'L', from: [x, y], to: current.start });
        current.closed = true;
        [x, y] = current.start;
      }
      lastType = 'z';
      continue;
    }
    const a = tokens.slice(i, i + ARGS[lower]).map(Number);
    i += ARGS[lower];
    const from: Point = [x, y];
    const abs = (px: number, py: number): Point => (rel ? [x + px, y + py] : [px, py]);
    if (lower === 'm') {
      [x, y] = abs(a[0], a[1]);
      current = { segments: [], closed: false, start: [x, y] };
      subpaths.push(current);
      cmd = rel ? 'l' : 'L'; // more pairs after a move are lines
      lastType = 'm';
      continue;
    }
    if (!current) {
      current = { segments: [], closed: false, start: [x, y] };
      subpaths.push(current);
    }
    let to: Point;
    if (lower === 'l' || lower === 'h' || lower === 'v') {
      to = lower === 'l' ? abs(a[0], a[1]) : lower === 'h' ? [rel ? x + a[0] : a[0], y] : [x, rel ? y + a[0] : a[0]];
      current.segments.push({ type: 'L', from, to });
      lastControl = undefined;
    } else if (lower === 'c' || lower === 's') {
      const c1: Point =
        lower === 'c' ? abs(a[0], a[1]) : lastControl && (lastType === 'c' || lastType === 's') ? [2 * x - lastControl[0], 2 * y - lastControl[1]] : [x, y];
      const c2 = lower === 'c' ? abs(a[2], a[3]) : abs(a[0], a[1]);
      to = lower === 'c' ? abs(a[4], a[5]) : abs(a[2], a[3]);
      current.segments.push({ type: 'C', from, c1, c2, to });
      lastControl = c2;
    } else if (lower === 'q' || lower === 't') {
      const c: Point =
        lower === 'q' ? abs(a[0], a[1]) : lastControl && (lastType === 'q' || lastType === 't') ? [2 * x - lastControl[0], 2 * y - lastControl[1]] : [x, y];
      to = lower === 'q' ? abs(a[2], a[3]) : abs(a[0], a[1]);
      current.segments.push({ type: 'Q', from, c, to });
      lastControl = c;
    } else {
      to = abs(a[5], a[6]);
      current.segments.push({ type: 'A', from, rx: Math.abs(a[0]), ry: Math.abs(a[1]), rotation: a[2], large: a[3] !== 0, sweep: a[4] !== 0, to });
      lastControl = undefined;
    }
    [x, y] = to;
    lastType = lower;
  }
  return subpaths;
}

/** A point `t` (0 to 1) along a segment. */
function at(s: Segment, t: number): Point {
  const u = 1 - t;
  if (s.type === 'L') return [s.from[0] + (s.to[0] - s.from[0]) * t, s.from[1] + (s.to[1] - s.from[1]) * t];
  if (s.type === 'Q') return [u * u * s.from[0] + 2 * u * t * s.c[0] + t * t * s.to[0], u * u * s.from[1] + 2 * u * t * s.c[1] + t * t * s.to[1]];
  if (s.type === 'C')
    return [
      u * u * u * s.from[0] + 3 * u * u * t * s.c1[0] + 3 * u * t * t * s.c2[0] + t * t * t * s.to[0],
      u * u * u * s.from[1] + 3 * u * u * t * s.c1[1] + 3 * u * t * t * s.c2[1] + t * t * t * s.to[1],
    ];
  return arcAt(s, t);
}

/** SVG's endpoint arc as a center, radii and angles (the SVG spec's appendix F.6.5). */
function arcAt(s: Extract<Segment, { type: 'A' }>, t: number): Point {
  const [x1, y1] = s.from;
  const [x2, y2] = s.to;
  let { rx, ry } = s;
  if (rx === 0 || ry === 0 || (x1 === x2 && y1 === y2)) return [x1 + (x2 - x1) * t, y1 + (y2 - y1) * t];
  const phi = (s.rotation * Math.PI) / 180;
  const cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
  const xp = cos * dx + sin * dy, yp = -sin * dx + cos * dy;
  const lambda = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lambda > 1) {
    rx *= Math.sqrt(lambda);
    ry *= Math.sqrt(lambda);
  }
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const den = rx * rx * yp * yp + ry * ry * xp * xp;
  let k = Math.sqrt(Math.max(0, num / den));
  if (s.large === s.sweep) k = -k;
  const cxp = (k * rx * yp) / ry, cyp = (-k * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x2) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y2) / 2;
  const angle = (ux: number, uy: number, vx: number, vy: number) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const theta1 = angle(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let delta = angle((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!s.sweep && delta > 0) delta -= 2 * Math.PI;
  if (s.sweep && delta < 0) delta += 2 * Math.PI;
  const theta = theta1 + delta * t;
  return [cx + rx * Math.cos(theta) * cos - ry * Math.sin(theta) * sin, cy + rx * Math.cos(theta) * sin + ry * Math.sin(theta) * cos];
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
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

const area = (poly: Point[]) => Math.abs(poly.reduce((sum, [x, y], i) => {
  const [nx, ny] = poly[(i + 1) % poly.length];
  return sum + x * ny - nx * y;
}, 0)) / 2;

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
 * solid.ts names the few it can't know. plan.ts draws them.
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

const nearest = (p: Point, poly: Point[]) => {
  let best = Infinity;
  for (let i = 1; i < poly.length; i++) {
    const [ax, ay] = poly[i - 1], [bx, by] = poly[i];
    const dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy));
  }
  return best;
};

/** Whether `way` leaves `p` at about a right angle to the edge there, with the edge going on both ways far enough to round a corner on it. */
const square = (p: Point, way: Point, poly: Point[]) => {
  const length = Math.hypot(way[0], way[1]) || 1;
  const [ux, uy] = [way[0] / length, way[1] / length];
  return nearest(p, poly) < 0.3 && [-1.6, 1.6].every((s) => nearest([p[0] - uy * s, p[1] + ux * s], poly) < 0.35);
};

/**
 * What `npm run meta` writes for solid: each part's job, and `through`, short lines that carry the
 * cuts on through the edges they reach, each with its part ('' for none), so a cut that moves takes
 * its ends along.
 */
export function solidJobs(d: string, kinds: string, override?: string, drawn: Readonly<Record<number, string>> = {}): { jobs: string; through: string[] } {
  // (a part drawn again for solid may hold more shapes: its first one stands for it)
  const subs = splitPath(d).map((p, i) => parsePath(drawn[i] ?? p)[0]);
  const polys = subs.map((s) => sample(s, 48, 16));
  const across = (poly: Point[]) => Math.min(...[0, 1].map((k) => Math.max(...poly.map((p) => p[k])) - Math.min(...poly.map((p) => p[k]))));
  const bodies = [...kinds].map((k, i) => ((override && override[i] !== '.' ? override[i] : { b: 'F', p: 'P' }[k] ?? '').match(/[FP]/) ? i : -1)).filter((i) => i >= 0);
  const ends = polys.map((poly) => [poly[0], poly[poly.length - 1]]);
  const reaches = (p: Point, own: number, others: number[]) => others.some((j) => j !== own && nearest(p, polys[j]) < TOUCH);
  const all = subs.map((_, i) => i);
  const auto = [...kinds].map((kind, i) => {
    // (a dot on its own is a line's end, not a shape)
    if (kind === 'b') return across(polys[i]) < 2 ? 'L' : 'F';
    if (kind === 'p') return 'P';
    if (kind === 's') return 'S';
    if (kind === 'l' || !bodies.length) return 'L';
    if (kind === 'h') return across(polys[i]) - 1.5 >= RING_MIDDLE ? 'E' : 'H';
    if (isClosed(subs[i])) return 'H';
    return subpathLength(subs[i]) > 0.5 && ends[i].some((p) => reaches(p, i, bodies)) && ends[i].every((p) => reaches(p, i, all)) ? 'D' : 'N';
  });
  const jobs = override ? [...override].map((o, i) => (o === '.' ? auto[i] : o)).join('') : auto.join('');
  const n = (v: number) => String(Math.round(v * 100) / 100);
  const through = subs.map(() => '');
  [...jobs].forEach((job, i) => {
    if (!'DNH'.includes(job) || isClosed(subs[i])) return;
    if (job === 'H') {
      // an opening (a doorway): cleared past the edge it stands on, or a hairline is left there
      const [a, b] = ends[i];
      const top = polys[i][Math.floor(polys[i].length / 2)];
      const [mx, my] = [(a[0] + b[0]) / 2 - top[0], (a[1] + b[1]) / 2 - top[1]];
      const k = RUN / (Math.hypot(mx, my) || 1);
      through[i] += `M${n(a[0])} ${n(a[1])}l${n(mx * k)} ${n(my * k)}L${n(b[0] + mx * k)} ${n(b[1] + my * k)}L${n(b[0])} ${n(b[1])}`;
      return;
    }
    ends[i].forEach((p, k) => {
      if (!reaches(p, i, bodies)) return;
      const poly = k ? polys[i] : [...polys[i]].reverse();
      const from = [...poly].reverse().find((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.15) ?? poly[0];
      const length = Math.hypot(p[0] - from[0], p[1] - from[1]) || 1;
      const way: Point = [((p[0] - from[0]) / length) * RUN, ((p[1] - from[1]) / length) * RUN];
      // straight through the edge, the gap's mouth can be rounded (an absolute L says so); slantwise it can't
      const straight = bodies.some((j) => j !== i && square(p, way, polys[j]));
      through[i] += straight ? `M${n(p[0])} ${n(p[1])}L${n(p[0] + way[0])} ${n(p[1] + way[1])}` : `M${n(p[0])} ${n(p[1])}l${n(way[0])} ${n(way[1])}`;
    });
  });
  return { jobs, through };
}

/** The subpaths of a `d` string, as strings: the set starts each one with an absolute M. */
export const splitPath = (d: string) => d.split(/(?=M)/);

/** A part's length, rounded up, with room to spare: a dash this long covers it. */
export const partLength = (part: string): number => Math.ceil(parsePath(part).reduce((sum, sub) => sum + subpathLength(sub), 0) * 10) / 10 + 0.5;

/**
 * What `npm run meta` writes for each icon, worked out from its path: the kinds (`classify`, or
 * the override) and each part's length, rounded up with room to spare so a dash covers it.
 * paths.test.ts compares it with meta.generated.ts.
 */
export function iconMeta(paths: Record<string, string>, overrides: Record<string, string | undefined>, solids: Record<string, string | undefined> = {}, drawn: Record<string, Readonly<Record<number, string>> | undefined> = {}) {
  const out: Record<string, { kinds: string; lengths: number[]; jobs: string; through: string[] }> = {};
  for (const [name, d] of Object.entries(paths)) {
    const parts = splitPath(d).length;
    const override = overrides[name];
    if (override && (override.length !== parts || !/^[bhclsp]+$/.test(override))) {
      throw new Error(`kindOverrides.ts: ${name} has ${parts} parts, so it needs ${parts} of b h c l s p, not '${override}'`);
    }
    const solid = solids[name];
    if (solid && (solid.length !== parts || !new RegExp(`^[.${SOLID_JOBS}]+$`).test(solid))) {
      throw new Error(`solid.ts: ${name} has ${parts} parts, so it needs ${parts} of . ${[...SOLID_JOBS].join(' ')}, not '${solid}'`);
    }
    const kinds = override ?? classify(d);
    out[name] = {
      kinds,
      ...solidJobs(d, kinds, solid, drawn[name]),
      lengths: splitPath(d).map(partLength),
    };
  }
  return out;
}
