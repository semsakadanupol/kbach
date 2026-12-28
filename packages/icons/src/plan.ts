import { ICON_PATHS } from './paths';
import { ICON_KINDS, ICON_SOLID } from './meta.generated';
import { SOLID_DETAILS, SOLID_PATHS } from './solidPaths';

/** The set's one line width, on the 24 grid. Not an option: every icon is drawn for it. */
export const ICON_STROKE = 1.5;
/** An icon of nothing but lines (an arrow, a check) in solid: bolder, to stand beside the filled ones. */
export const SOLID_STROKE = 2.25;
/** A line beside a fill in solid (a handle, a stem): thinner than this it looks left over from the outline. */
const SOLID_LINE = 2;
/** How far the mouth of a gap is rounded, where it runs straight out through an edge. */
const SOLID_ROUND = 0.7;
/** Every gap in solid: a divider, a detail, the space around a piece on top. As wide as the line it stands for. */
const SOLID_GAP = 1.5;
/** A dot cut out of a fill: larger than drawn, or it closes up at small sizes. */
const SOLID_DOT = 2.1;

/** The three looks: lines (the drawing as it is), solid (filled, details cut out), duotone (lines over a tint). */
export const ICON_VARIANTS = ['outline', 'solid', 'duotone'] as const;
export type IconVariant = (typeof ICON_VARIANTS)[number];

/** What a node is for, so each renderer can animate it its own way (motion.ts, native.tsx). */
export type IconRole =
  | 'stroke' | 'fill' | 'tone' | 'ping' | 'star'
  /** What a part paints in a mask: it moves with the part. */
  | 'cut'
  /** Everything, for an icon that moves as one (`auto`). */
  | 'all'
  /** The water's two nested groups: one that moves with its edge, and the same undone for the drawing inside (waterPlan). */
  | 'water' | 'unwater'
  /** The paler wave that runs ahead of the water. */
  | 'ahead';

/**
 * One element of a drawn icon, for any renderer: React DOM and `<kb-icon>` make SVG elements of
 * it, React Native makes react-native-svg components. Attribute names are SVG's (`stroke-width`,
 * `maskUnits`); React's camelCase is `reactAttrs()`.
 */
export type IconNode = {
  tag: 'path' | 'g' | 'mask' | 'rect' | 'clipPath';
  attrs: Record<string, string | number>;
  role?: IconRole;
  /** The part's place in the icon (for a stroke or fill), or the star's (for a sparkle). */
  index?: number;
  children?: IconNode[];
};

export const ICON_EFFECTS = ['ping', 'sparkle', 'draw', 'fill', 'auto'] as const;
export type IconEffect = (typeof ICON_EFFECTS)[number];

export type PlanOptions = {
  variant?: IconVariant;
  /** Unique to this drawing: its masks' ids start with it. */
  id: string;
  /** Duotone's tint, and the sparkles' color. The icon's own color when not given. */
  tone?: string;
  /**
   * What an animation needs drawn besides the icon: a copy that grows and fades (ping), stars
   * around it (sparkle), its outline over rising water (draw, fill), or its parts apart (auto).
   */
  effect?: IconEffect;
  /** Put the stroke width on the masks' paths too: React Native's masks don't inherit it. */
  explicitStroke?: boolean;
};

/** Each part of an icon (each starts with an absolute M) and what it is: see geometry.ts's `classify`. */
export function iconParts(name: string): { d: string; kind: string }[] | undefined {
  const d = (ICON_PATHS as Record<string, string>)[name];
  if (!d) return undefined;
  const kinds = (ICON_KINDS as Record<string, string>)[name];
  return d.split(/(?=M)/).map((part, i) => ({ d: part, kind: kinds[i] ?? 'l' }));
}

/** Four-pointed stars around the icon for `sparkle`: x, y and radius on the 24 grid, partly outside it. */
export const SPARKLES: readonly (readonly [number, number, number])[] = [
  [21.5, 2.5, 4],
  [2, 20.5, 3],
  [23.5, 13.5, 2.2],
];

/** One sparkle's path: four points, the sides curving in. */
export const sparklePath = ([x, y, r]: readonly [number, number, number]) => {
  const k = r * 0.12;
  const f = (v: number) => Math.round(v * 100) / 100;
  return (
    `M${f(x)} ${f(y - r)}Q${f(x + k)} ${f(y - k)} ${f(x + r)} ${f(y)}Q${f(x + k)} ${f(y + k)} ${f(x)} ${f(y + r)}` +
    `Q${f(x - k)} ${f(y + k)} ${f(x - r)} ${f(y)}Q${f(x - k)} ${f(y - k)} ${f(x)} ${f(y - r)}Z`
  );
};

// a mask covers a little past the box, for strokes on its edge
const BOX = { x: -2, y: -2, width: 28, height: 28 };
/** The same for `auto`, whose parts may move past the box (native.tsx draws that much too). */
export const ROOM = 6;
const ROOMY = { x: -ROOM, y: -ROOM, width: 24 + 2 * ROOM, height: 24 + 2 * ROOM };

/** Each part's job in solid, and what carries its cut on through the edge (geometry.ts's solidJobs). */
function solidParts(name: string): { jobs: string; through: Record<number, string> } {
  const [jobs, ...rest] = (ICON_SOLID as Record<string, string>)[name].split('|');
  const through: Record<number, string> = {};
  for (const r of rest) through[parseInt(r, 10)] = r.replace(/^\d+/, '');
  return { jobs, through };
}

/** A gap's run through an edge, from `through`: its mouth rounded where it leaves straight (written with an L), or a plain line. */
function mouths(through: string): { d: string; filled: boolean }[] {
  return through.split(/(?=M)/).map((d) => {
    const m = /^M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)$/.exec(d);
    if (!m) return { d, filled: false };
    const [x, y, tx, ty] = m.slice(1).map(Number);
    const length = Math.hypot(tx - x, ty - y);
    const [ux, uy] = [(tx - x) / length, (ty - y) / length];
    const half = SOLID_GAP / 2;
    const edge = ICON_STROKE / 2;
    // `a` along the way out, `b` across it
    const at = (a: number, b: number) => `${r2(x + ux * a - uy * b)} ${r2(y + uy * a + ux * b)}`;
    const side = (s: number) => [at(edge - SOLID_ROUND, s * half), at(edge, s * half), at(edge, s * (half + SOLID_ROUND)), at(edge + 1, s * (half + SOLID_ROUND))];
    const [p, q] = [side(1), side(-1)];
    return { d: `M${at(-0.2, half)}L${p[0]}Q${p[1]} ${p[2]}L${p[3]}L${q[3]}L${q[2]}Q${q[1]} ${q[0]}L${at(-0.2, -half)}z`, filled: true };
  });
}

/** A line of no length, for a dot. */
const isDot = (d: string) => /h\.01$/.test(d);

/** Whether solid fills something. An icon of nothing but lines (an arrow) is only bolder there. */
export const hasFill = (name: string) => /[FP]/.test(solidParts(name).jobs);

/**
 * What to draw for one icon in one look, as nodes (masks first). Undefined for a name the set
 * doesn't have.
 *
 *   outline  every part as a line. A separate part (s, p) clears a gap in the others first
 *   duotone  the same, over a tint of the bodies (holes left clear, evenodd)
 *   solid    the bodies filled, and each other part drawn or cut out by its job (solidNodes)
 *
 * Mask paths carry no stroke width of their own (unless `explicitStroke`): they inherit it.
 */
export function iconPlan(name: string, o: PlanOptions): IconNode[] | undefined {
  const variant = o.variant ?? 'outline';
  // draw brings the filled looks in with water, after their lines. fill is a visit to the other look
  if (o.effect === 'fill' || (o.effect === 'draw' && variant !== 'outline' && (variant === 'duotone' || (name in ICON_SOLID && hasFill(name))))) {
    const look = (v: IconVariant, id: string) => iconPlan(name, { ...o, effect: undefined, variant: v, id: o.id + id });
    const mine = look(variant, 'a');
    if (!mine) return undefined;
    if (o.effect === 'draw') return waterPlan(still(mine), look('outline', 'b')!, o.id, 1);
    return variant === 'solid' ? waterPlan(mine, look('outline', 'b')!, o.id, 1) : waterPlan(look('solid', 'b')!, mine, o.id, 0);
  }
  const parts = iconParts(name);
  if (!parts) return undefined;
  const apart = o.effect === 'auto';
  const box = apart ? ROOMY : BOX;
  const mask = (suffix: string, children: IconNode[]): IconNode => ({
    tag: 'mask',
    attrs: { id: o.id + suffix, maskUnits: 'userSpaceOnUse', ...box },
    children: [{ tag: 'rect', attrs: { ...box, fill: '#fff', stroke: 'none' } }, ...children],
  });
  const stroke = (p: { d: string }, i: number): IconNode => ({ tag: 'path', attrs: { d: p.d }, role: 'stroke', index: i });
  const tint = (d: string, evenodd: boolean, index?: number): IconNode => ({
    tag: 'path',
    attrs: { d, fill: o.tone ?? 'currentColor', 'fill-opacity': o.tone ? 1 : 0.2, stroke: 'none', ...(evenodd ? { 'fill-rule': 'evenodd' } : {}) },
    role: 'tone',
    ...(index === undefined ? {} : { index }),
  });
  const masked = (id: string | undefined, children: IconNode[]): IconNode => ({
    tag: 'g',
    attrs: id ? { mask: `url(#${o.id}${id})` } : {},
    children,
  });
  const ink = (index: number, d: string, color: string, width: number | undefined = o.explicitStroke ? ICON_STROKE : undefined, filled = false): IconNode => ({
    tag: 'path',
    attrs: { d, fill: filled ? color : 'none', stroke: color, ...(width ? { 'stroke-width': width } : {}) },
    role: 'cut',
    index,
  });

  const nodes: IconNode[] = [];
  if (variant === 'solid') {
    const { jobs, through } = solidParts(name);
    const drawnFor = (SOLID_PATHS as Record<string, Readonly<Record<number, string>> | undefined>)[name];
    if (drawnFor) parts.forEach((p, i) => (p.d = drawnFor[i] ?? p.d));
    if (!/[FP]/.test(jobs)) {
      // nothing to fill: the outline, bolder. A small line (N) keeps its weight, a slash its gap
      const width = { 'stroke-width': SOLID_STROKE };
      const slash = jobs.indexOf('S');
      if (slash >= 0) nodes.push(mask('s', [ink(slash, parts[slash].d, '#000', SOLID_STROKE + 2 * SOLID_GAP)]));
      const line = (p: { d: string }, i: number): IconNode => {
        const node = stroke(p, i);
        return jobs[i] === 'N' ? { ...node, attrs: { ...node.attrs, 'stroke-width': ICON_STROKE } } : node;
      };
      const drawn = parts.map(line);
      const rest = drawn.filter((n) => n.index !== slash);
      nodes.push({ tag: 'g', attrs: width, children: slash >= 0 ? [masked('s', rest), drawn[slash]] : rest });
    } else {
      // painted in the parts' order: the mask starts white (all shown), cuts are black in it, and
      // a piece on top blacks out a gap around itself, then whitens its own shape
      const paint: IconNode[] = [];
      const shown: IconNode[] = [];
      const ends: IconNode[] = [];
      const gap = ICON_STROKE + 2 * SOLID_GAP;
      const bold = SOLID_LINE - ICON_STROKE;
      parts.forEach((p, i) => {
        const job = jobs[i];
        if (job === 'F' || job === 'P') shown.push({ tag: 'path', attrs: { d: p.d, fill: 'currentColor' }, role: 'fill', index: i });
        else if (job === 'L' || job === 'S' || job === 'W') {
          const line = stroke(p, i);
          shown.push({ ...line, attrs: { ...line.attrs, 'stroke-width': SOLID_LINE } });
        }
        // a body drawn over a page covers its clear inside (a printer over its paper)
        if (job === 'F' && jobs.slice(0, i).includes('W')) paint.push(ink(i, p.d, '#fff', undefined, true));
        if (job === 'P') paint.push(ink(i, p.d, '#000', gap, true), ink(i, p.d, '#fff', undefined, true));
        else if (job === 'S') paint.push(ink(i, p.d, '#000', gap + bold), ink(i, p.d, '#fff', SOLID_LINE));
        else if (job === 'W') paint.push({ tag: 'path', attrs: { d: p.d, fill: '#000', stroke: 'none' }, role: 'cut', index: i }, ink(i, p.d, '#fff', SOLID_LINE));
        else if (job === 'D' || job === 'E') paint.push(ink(i, p.d, '#000', SOLID_GAP));
        else if (job === 'N') paint.push(ink(i, p.d, '#000', isDot(p.d) ? SOLID_DOT : undefined));
        else if (job === 'H') paint.push(ink(i, p.d.replace(/z?$/, 'z'), '#000', undefined, true));
        if (through[i]) {
          for (const m of mouths(through[i])) {
            ends.push(m.filled ? { tag: 'path', attrs: { d: m.d, fill: '#000', stroke: 'none' }, role: 'cut', index: i } : ink(i, m.d, '#000', SOLID_GAP));
          }
        }
      });
      paint.push(...ends);
      // after the parts, or a piece on top would paint its own detail over
      const [on, detail] = (SOLID_DETAILS as Record<string, readonly [number, string] | undefined>)[name] ?? [0, ''];
      for (const d of detail.split(/(?=M)/).filter(Boolean)) paint.push(ink(on, d, '#000', isDot(d) ? SOLID_DOT : undefined));
      if (paint.length) nodes.push(mask('s', paint));
      nodes.push(masked(paint.length ? 's' : undefined, shown));
    }
  } else {
    // the gap around a separate part: as wide each side as the outline's, past its edge
    const separate = parts.map((p, i) => ({ ...p, i })).filter((p) => 'sp'.includes(p.kind));
    if (separate.length) nodes.push(mask('g', separate.map((p) => ink(p.i, p.d, '#000', ICON_STROKE * 2.25, p.kind === 'p'))));
    const bodies = parts.map((p, i) => ({ ...p, i })).filter((p) => 'bh'.includes(p.kind));
    let under: IconNode[] = [];
    if (variant === 'duotone' && bodies.length) {
      const holes = bodies.filter((p) => p.kind === 'h');
      if (!apart) under = [tint(bodies.map((p) => p.d).join(''), true)];
      else {
        // a tint for each body and the holes in a mask: the same picture, in parts that can move
        const clear = holes.map((p): IconNode => ({ tag: 'path', attrs: { d: p.d, fill: '#000', stroke: 'none' }, role: 'cut', index: p.i }));
        if (holes.length) nodes.push(mask('t', clear));
        under = [masked(holes.length ? 't' : undefined, bodies.filter((p) => p.kind === 'b').map((p) => tint(p.d, false, p.i)))];
      }
    }
    nodes.push(masked(separate.length ? 'g' : undefined, [...under, ...parts.map(stroke).filter((_, i) => !'sp'.includes(parts[i].kind))]));
    for (const p of separate) {
      if (variant === 'duotone' && p.kind === 'p') nodes.push(tint(p.d, false, p.i));
      nodes.push(stroke(p, p.i));
    }
  }

  if (apart) return [...nodes.filter((n) => n.tag === 'mask'), { tag: 'g', attrs: {}, role: 'all', children: nodes.filter((n) => n.tag !== 'mask') }];
  if (o.effect === 'ping') {
    nodes.unshift({ tag: 'g', attrs: { fill: 'none' }, role: 'ping', children: parts.map((p) => ({ tag: 'path', attrs: { d: p.d } })) });
  } else if (o.effect === 'sparkle') {
    nodes.push({
      tag: 'g',
      attrs: { fill: o.tone ?? 'currentColor', stroke: 'none' },
      children: SPARKLES.map((s, k) => ({ tag: 'path', attrs: { d: sparklePath(s) }, role: 'star', index: k })),
    });
  }
  return nodes;
}

/** An SVG attribute name as React (and react-native-svg) spell it: `stroke-width` → `strokeWidth`. */
export const reactName = (attr: string) => attr.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());

/** The same nodes with no roles: no animation moves them. */
const still = (nodes: IconNode[]): IconNode[] =>
  nodes.map(({ role: _role, index: _index, children, ...node }) => (children ? { ...node, children: still(children) } : node));

/** How far the water travels between empty and full, on the 24 grid: past the box at both ends, its waves too. */
export const WATER_RISE = 32;
/** How far its waves run in one round: a whole number of them, so a loop has no seam. */
export const WATER_FLOW = 24;
const WAVE = 12;
/** How strong the wave ahead of the water is. */
export const WAVE_AHEAD = 0.35;

/** The water's edge at height `y`, closed below it (`side` 1) or above it (-1). */
function wave(y: number, height: number, side: 1 | -1, shift = 0): string {
  const from = -30 + shift;
  let d = `M${from} ${y}q${WAVE / 4} ${-height} ${WAVE / 2} 0`;
  for (let x = from + WAVE / 2; x < 54; x += WAVE / 2) d += `t${WAVE / 2} 0`;
  return d + `V${y + side * 64}H${from}z`;
}

/**
 * Two looks of an icon with water between them: `below` shows under the water's edge, `above` over
 * it, and a paler wave of `below` runs a little ahead. `rest` is where the water stands when
 * nothing moves it: 1 full (all `below`), 0 empty (all `above`).
 *
 * The edge is a clip path that never changes: Safari doesn't repaint one that is animated. The
 * group it is on moves instead, and the drawing inside is moved back by as much. `level` (0 to 1)
 * and `flow` place it for one frame of a change drawn by hand (morph.ts); without them the
 * groups only carry their roles, for motion.ts and native.tsx to move.
 */
export function waterPlan(below: IconNode[], above: IconNode[], id: string, rest: 0 | 1, level?: number, flow = 0): IconNode[] {
  const y = rest ? -4 : WATER_RISE - 4;
  const edges = { w: wave(y, 2, 1), v: wave(y, 2, -1), u: wave(y - 1.6, 2.6, 1, 4.5) };
  const dy = level === undefined ? 0 : (rest - level) * WATER_RISE;
  const move = (x: number, dyy: number): Record<string, string> => (level === undefined ? {} : { transform: `translate(${r2(x)} ${r2(dyy)})` });
  const dx = -flow * WATER_FLOW;
  const layer = (edge: string, children: IconNode[]): IconNode => ({
    tag: 'g',
    role: 'water',
    attrs: { ...move(dx, dy), 'clip-path': `url(#${id}${edge})` },
    children: [{ tag: 'g', role: 'unwater', attrs: move(-dx, -dy), children }],
  });
  const masks = [...below, ...above].filter((n) => n.tag === 'mask');
  const drawn = (nodes: IconNode[]) => nodes.filter((n) => n.tag !== 'mask');
  return [
    ...masks,
    ...Object.entries(edges).map(([k, d]): IconNode => ({ tag: 'clipPath', attrs: { id: id + k }, children: [{ tag: 'path', attrs: { d } }] })),
    // none of it at rest: two copies of one edge would thicken it
    { tag: 'g', role: 'ahead', attrs: { opacity: level === undefined ? 0 : r2(WAVE_AHEAD * Math.min(1, 5 * level * (1 - level))) }, children: [layer('u', still(drawn(below)))] },
    layer('w', drawn(below)),
    layer('v', drawn(above)),
  ];
}

const r2 = (v: number) => Math.round(v * 100) / 100;
