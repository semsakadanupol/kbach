import { ICON_STROKE, iconParts, type IconNode, type IconVariant } from './drawing';
import { parsePath, sample } from './geometry';
import { iconPlan } from './plan';

/** Icons as shapes made of points, which a morph can bend (morphBend.ts). */

/** What an icon looks like between two changes. */
export type Look = { name: string; variant: IconVariant; tone?: string };

export type Point = readonly [number, number];

/** A line as many points, and how far along it each is (0 to 1). */
export type Line = {
  points: Point[];
  at: number[];
  /** The ends of its segments and a few spots on each curve, as shares of the way: a morph must not cut them off. */
  corners: number[];
  closed: boolean;
  length: number;
};

/** One shape on screen: a part, or what a part paints in the solid look's mask. */
export type Shape = {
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

export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const mix = (from: number, to: number, u: number) => from + (to - from) * u;

/** Points on each curve, and how many of those to keep as corners. */
const CURVE_POINTS = 48;
const CURVE_CORNERS = 6;

/** The lines of a path, one for each subpath. */
function linesOf(d: string): Line[] {
  return parsePath(d).map((subpath) => {
    const points = sample(subpath, CURVE_POINTS);
    const lengths = [0];
    for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i], points[i - 1]));
    const length = lengths[lengths.length - 1] || 1e-6;
    const at = lengths.map((soFar) => soFar / length);

    const corners = [0];
    let i = 0;
    for (const segment of subpath.segments) {
      if (segment.type === 'L') {
        corners.push(at[++i]);
        continue;
      }
      for (let k = 0; k < CURVE_CORNERS; k++) corners.push(at[(i += CURVE_POINTS / CURVE_CORNERS)]);
    }

    const meets = subpath.closed || distance(points[0], points[points.length - 1]) < 0.02;
    return { points, at, corners, closed: length > 0.5 && meets, length };
  });
}

/** The point a share of the way along. */
export function along({ points, at }: Line, share: number): Point {
  if (share <= 0) return points[0];
  if (share >= 1) return points[points.length - 1];
  let before = 0;
  let after = at.length - 1;
  while (after - before > 1) {
    const middle = (before + after) >> 1;
    if (at[middle] <= share) before = middle;
    else after = middle;
  }
  const [a, b] = [points[before], points[after]];
  const u = (share - at[before]) / (at[after] - at[before] || 1);
  return [mix(a[0], b[0], u), mix(a[1], b[1], u)];
}

/** A point turned about the icon's middle. */
export function turned(point: Point, angle: number): Point {
  if (!angle) return point;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const [x, y] = [point[0] - 12, point[1] - 12];
  return [12 + x * cos - y * sin, 12 + x * sin + y * cos];
}

/** An icon's look as shapes, taken from its plan, so the first and last frames are the icon itself. */
export function shapesOf(look: Look): Shape[] {
  const parts = iconParts(look.name);
  const nodes = iconPlan(look.name, { id: 'x', variant: look.variant });
  if (!parts || !nodes) return [];
  const shapes: Shape[] = [];

  const visit = (node: IconNode, layer: Shape['layer'], inheritedWidth: number) => {
    if (node.tag === 'rect' || node.role === 'tone') return;
    const width = Number(node.attrs['stroke-width'] ?? inheritedWidth);
    if (node.tag !== 'path') {
      const inner = node.tag === 'mask' ? 'mask' : node.attrs.mask ? 'under' : layer;
      node.children?.forEach((child) => visit(child, inner, width));
      return;
    }

    const { d, fill, stroke } = node.attrs;
    const inMask = layer === 'mask';
    const hasLine = stroke !== 'none';
    const kind = node.index === undefined ? '' : parts[node.index].kind;
    const isTinted = !inMask && look.variant === 'duotone' && ['b', 'h', 'p'].includes(kind);
    for (const line of linesOf(String(d))) {
      shapes.push({
        line,
        layer,
        fill: fill && fill !== 'none' ? 1 : 0,
        width: hasLine ? width : 0,
        ink: inMask ? String(hasLine ? stroke : fill) : 'currentColor',
        tint: isTinted ? 1 : 0,
        apart: kind === 'p',
        shown: 1,
      });
    }
  };
  nodes.forEach((node) => visit(node, 'top', ICON_STROKE));
  return shapes;
}
