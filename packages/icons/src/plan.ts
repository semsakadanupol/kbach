import {
  ICON_STROKE,
  iconParts,
  penFor,
  round2,
  type IconNode,
  type IconPart,
  type IconVariant,
  type Pen,
} from './drawing';
import { hasFill, solidNodes, solidParts } from './solidPlan';
import { still, waterPlan } from './water';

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

/**
 * What to draw for one icon in one look, as nodes (masks first). Undefined for a name the set
 * doesn't have.
 *
 *   outline  every part as a line. A separate part (s, p) clears a gap in the others first
 *   duotone  the same, over a tint of the bodies (holes left clear, evenodd)
 *   solid    the bodies filled, and each other part drawn or cut out by its job (solidPlan.ts)
 *
 * Mask paths carry no stroke width of their own (unless `explicitStroke`): they inherit it.
 */
export function iconPlan(name: string, options: PlanOptions): IconNode[] | undefined {
  const { variant = 'outline', effect } = options;
  const drawn = iconParts(name);
  if (!drawn) return undefined;
  if (effect === 'fill' || (effect === 'draw' && drawsWater(name, variant))) return wateredPlan(name, options);

  const parts = variant === 'solid' ? solidParts(name, drawn) : drawn;
  const pen = penFor({ ...options, apart: effect === 'auto' });
  const nodes = variant === 'solid' ? solidNodes(name, parts, pen) : lineNodes(parts, variant === 'duotone', pen);

  switch (effect) {
    case 'auto': {
      const masks = nodes.filter((node) => node.tag === 'mask');
      const shown = nodes.filter((node) => node.tag !== 'mask');
      return [...masks, { tag: 'g', attrs: {}, role: 'all', children: shown }];
    }
    case 'ping':
      return [pingCopy(parts), ...nodes];
    case 'sparkle':
      return [...nodes, stars(options.tone)];
    default:
      return nodes;
  }
}

/** Whether an icon's `draw` brings water: a look with a fill, and an icon with something to fill. */
export const drawsWater = (name: string, variant?: IconVariant) =>
  variant === 'duotone' || (variant === 'solid' && hasFill(name));

/** `draw` brings the filled looks in with water, after their lines. `fill` is a visit to the other look. */
function wateredPlan(name: string, options: PlanOptions): IconNode[] {
  const { id, variant = 'outline', effect } = options;
  const look = (variant: IconVariant, suffix: string) =>
    iconPlan(name, { ...options, effect: undefined, variant, id: id + suffix })!;

  const own = look(variant, 'a');
  if (effect === 'draw') return waterPlan(still(own), look('outline', 'b'), id, 1);
  if (variant === 'solid') return waterPlan(own, look('outline', 'b'), id, 1);
  return waterPlan(look('solid', 'b'), own, id, 0);
}

/** Outline, and with `tinted` duotone. */
function lineNodes(parts: IconPart[], tinted: boolean, pen: Pen): IconNode[] {
  const indexed = parts.map((part, index) => ({ ...part, index }));
  const ofKind = (kinds: string) => indexed.filter((part) => kinds.includes(part.kind));
  const separate = ofKind('sp');
  const bodies = ofKind('bh');
  const nodes: IconNode[] = [];

  if (separate.length) {
    // the gap around a separate part: as wide each side as the outline's, past its edge
    const width = ICON_STROKE * 2.25;
    nodes.push(pen.mask('g', separate.map((p) => pen.ink(p.index, p.d, '#000', { width, filled: p.kind === 'p' }))));
  }

  const under: IconNode[] = [];
  if (tinted && bodies.length) {
    if (pen.apart) {
      // a tint for each body and the holes in a mask: the same picture, in parts that can move
      const holes = ofKind('h');
      if (holes.length) nodes.push(pen.mask('t', holes.map((p) => pen.inside(p.index, p.d))));
      const tints = ofKind('b').map((p) => pen.tint(p.d, { index: p.index }));
      under.push(pen.masked(holes.length ? 't' : undefined, tints));
    } else {
      under.push(pen.tint(bodies.map((p) => p.d).join(''), { evenodd: true }));
    }
  }

  const lines = indexed.filter((p) => !separate.includes(p)).map((p) => pen.line(p.d, p.index));
  nodes.push(pen.masked(separate.length ? 'g' : undefined, [...under, ...lines]));
  for (const p of separate) {
    if (tinted && p.kind === 'p') nodes.push(pen.tint(p.d, { index: p.index }));
    nodes.push(pen.line(p.d, p.index));
  }
  return nodes;
}

/** `ping`'s copy, which grows out of the icon and fades. */
const pingCopy = (parts: IconPart[]): IconNode => ({
  tag: 'g',
  attrs: { fill: 'none' },
  role: 'ping',
  children: parts.map(({ d }) => ({ tag: 'path', attrs: { d } })),
});

const stars = (tone: string | undefined): IconNode => ({
  tag: 'g',
  attrs: { fill: tone ?? 'currentColor', stroke: 'none' },
  children: SPARKLES.map((spot, index) => ({ tag: 'path', attrs: { d: sparklePath(spot) }, role: 'star', index })),
});

/** Four-pointed stars around the icon for `sparkle`: x, y and radius on the 24 grid, partly outside it. */
export const SPARKLES: readonly (readonly [number, number, number])[] = [
  [21.5, 2.5, 4],
  [2, 20.5, 3],
  [23.5, 13.5, 2.2],
];

/** One sparkle's path: four points, the sides curving in. */
export function sparklePath([x, y, radius]: readonly [number, number, number]): string {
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

/** An SVG attribute name as React (and react-native-svg) spell it: `stroke-width` → `strokeWidth`. */
export const reactName = (attr: string) => attr.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
