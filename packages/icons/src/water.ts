import { round2, type IconNode } from './drawing';
import { fillFront } from './fills';

/** Color that turns one look into another, each icon in its own way: `draw` and `fill` (motion.ts), and a change of look (morph.ts). */

/** How strong the paler edge ahead of the color is. */
export const WAVE_AHEAD = 0.35;

/** The same nodes with no roles: no animation moves them. */
export const still = (nodes: IconNode[]): IconNode[] =>
  nodes.map(({ role: _role, index: _index, children, ...node }) =>
    children ? { ...node, children: still(children) } : node,
  );

const isMask = (node: IconNode) => node.tag === 'mask';

/**
 * Two looks of an icon with a front between them: `below` shows where the color has reached,
 * `above` where it hasn't, and a paler copy of `below` runs a little ahead. What the front is and
 * where it goes is the icon's own (fills.ts). `rest` is where it stands when nothing moves it: 1
 * full (all `below`), 0 empty (all `above`).
 *
 * The front is a clip path that never changes: Safari doesn't repaint one that is animated. The
 * group it is on moves instead, and the drawing inside is moved back by as much. `level` (0 to 1)
 * and `flow` place it for one frame of a change drawn by hand (morph.ts); without them the
 * groups also say how they move (`moves`), for motionCss.ts and nativePartMotion.ts.
 */
export function waterPlan(
  name: string,
  below: IconNode[],
  above: IconNode[],
  id: string,
  rest: 0 | 1,
  level?: number,
  flow = 0,
): IconNode[] {
  const front = fillFront(name);
  const byHand = level !== undefined;
  const now = level ?? rest;

  const clipped = (edge: 'w' | 'v' | 'u', children: IconNode[]): IconNode => {
    const place = edge === 'u' ? front.ahead : front.place;
    const placed = (matrix: number[]) => `matrix(${matrix.join(' ')})`;
    return {
      tag: 'g',
      role: 'water',
      attrs: { transform: placed(place.at(now, flow)), 'clip-path': `url(#${id}${edge})` },
      ...(byHand ? {} : { moves: { css: place.css(rest), at: place.at } }),
      children: [
        {
          tag: 'g',
          role: 'unwater',
          attrs: { transform: placed(place.undoneAt(now, flow)) },
          ...(byHand ? {} : { moves: { css: place.undoneCss(rest), at: place.undoneAt } }),
          children,
        },
      ],
    };
  };

  const edges = { w: front.reached, v: front.beyond, u: front.aheadPath ?? front.reached };
  const clipPaths = Object.entries(edges).map(([edge, d]): IconNode => ({
    tag: 'clipPath',
    attrs: { id: id + edge },
    children: [{ tag: 'path', attrs: { d } }],
  }));
  const masks = [...below, ...above].filter(isMask);
  const belowDrawn = below.filter((node) => !isMask(node));
  const aboveDrawn = above.filter((node) => !isMask(node));
  // none of the paler edge at rest: two copies of one edge would thicken it
  const ahead = byHand ? round2(WAVE_AHEAD * Math.min(1, 5 * level * (1 - level))) : 0;

  return [
    ...masks,
    ...clipPaths,
    { tag: 'g', role: 'ahead', attrs: { opacity: ahead }, children: [clipped('u', still(belowDrawn))] },
    clipped('w', belowDrawn),
    clipped('v', aboveDrawn),
  ];
}
