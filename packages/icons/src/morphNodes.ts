import { MASK_BOX, round2, type IconNode } from './drawing';
import type { Line, Shape } from './morphShapes';

/** A change's shapes as nodes, for any renderer. */
export function nodesOf(shapes: Shape[], id: string, tone: string | undefined): IconNode[] {
  const inLayer = (layer: Shape['layer']) => shapes.filter((shape) => shape.layer === layer);
  const withTint = (shape: Shape) => (shape.apart ? [...tintOf([shape], tone), pathNode(shape)] : [pathNode(shape)]);
  const cuts = inLayer('mask');
  const maskId = id + 'm';

  const nodes: IconNode[] = [];
  if (cuts.length) {
    nodes.push({
      tag: 'mask',
      attrs: { id: maskId, maskUnits: 'userSpaceOnUse', ...MASK_BOX },
      children: [{ tag: 'rect', attrs: { ...MASK_BOX, fill: '#fff', stroke: 'none' } }, ...cuts.map(pathNode)],
    });
  }
  const sharedTint = tintOf(shapes.filter((shape) => !shape.apart), tone);
  nodes.push({
    tag: 'g',
    attrs: cuts.length ? { mask: `url(#${maskId})` } : {},
    children: [...sharedTint, ...inLayer('under').flatMap(withTint)],
  });
  nodes.push(...inLayer('top').flatMap(withTint));
  return nodes;
}

const pathOf = ({ points, closed }: Pick<Line, 'points' | 'closed'>) =>
  'M' + points.map(([x, y]) => `${round2(x)} ${round2(y)}`).join('L') + (closed ? 'z' : '');

const pathNode = (shape: Shape): IconNode => ({
  tag: 'path',
  attrs: {
    d: pathOf(shape.line),
    fill: shape.fill > 0.01 ? shape.ink : 'none',
    'fill-opacity': round2(shape.fill),
    stroke: shape.width ? shape.ink : 'none',
    'stroke-width': round2(shape.width),
    ...(shape.shown < 1 ? { opacity: round2(shape.shown) } : {}),
  },
});

/** One tint for all of `shapes`, as strong as the strongest. */
function tintOf(shapes: Shape[], tone: string | undefined): IconNode[] {
  const tinted = shapes.filter((shape) => shape.tint > 0.01);
  if (!tinted.length) return [];
  const strongest = Math.max(...tinted.map((shape) => shape.tint));
  return [
    {
      tag: 'path',
      attrs: {
        d: tinted.map(({ line }) => pathOf({ points: line.points, closed: true })).join(''),
        fill: tone ?? 'currentColor',
        // so a hole stays clear while it moves
        'fill-rule': 'evenodd',
        stroke: 'none',
        'fill-opacity': round2((tone ? 1 : 0.2) * strongest),
      },
    },
  ];
}
