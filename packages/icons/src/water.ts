import { round2, type IconNode } from './drawing';

/** Water that turns one look into another: `draw` and `fill` (motion.ts), and a change of look (morph.ts). */

/** How far the water travels between empty and full, on the 24 grid: past the box at both ends, its waves too. */
export const WATER_RISE = 32;
/** How far its waves run in one round: a whole number of them, so a loop has no seam. */
export const WATER_FLOW = 24;
/** How strong the wave ahead of the water is. */
export const WAVE_AHEAD = 0.35;
/** One wave, from crest to crest. */
const WAVE = 12;

/** The water's edge at height `y`, closed below it (`side` 1) or above it (-1). */
function wave(y: number, height: number, side: 1 | -1, shift = 0): string {
  const from = -30 + shift;
  const half = WAVE / 2;
  let d = `M${from} ${y}q${WAVE / 4} ${-height} ${half} 0`;
  for (let x = from + half; x < 54; x += half) d += `t${half} 0`;
  return d + `V${y + side * 64}H${from}z`;
}

/** The same nodes with no roles: no animation moves them. */
export const still = (nodes: IconNode[]): IconNode[] =>
  nodes.map(({ role: _role, index: _index, children, ...node }) =>
    children ? { ...node, children: still(children) } : node,
  );

const isMask = (node: IconNode) => node.tag === 'mask';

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
  const byHand = level !== undefined;
  const y = rest ? -4 : WATER_RISE - 4;
  const edges = { w: wave(y, 2, 1), v: wave(y, 2, -1), u: wave(y - 1.6, 2.6, 1, 4.5) };

  const dx = -flow * WATER_FLOW;
  const dy = byHand ? (rest - level) * WATER_RISE : 0;
  const moved = (x: number, y: number): Record<string, string> =>
    byHand ? { transform: `translate(${round2(x)} ${round2(y)})` } : {};
  const clipped = (edge: keyof typeof edges, children: IconNode[]): IconNode => ({
    tag: 'g',
    role: 'water',
    attrs: { ...moved(dx, dy), 'clip-path': `url(#${id}${edge})` },
    children: [{ tag: 'g', role: 'unwater', attrs: moved(-dx, -dy), children }],
  });

  const masks = [...below, ...above].filter(isMask);
  const clipPaths = Object.entries(edges).map(([edge, d]): IconNode => ({
    tag: 'clipPath',
    attrs: { id: id + edge },
    children: [{ tag: 'path', attrs: { d } }],
  }));
  const belowDrawn = below.filter((node) => !isMask(node));
  const aboveDrawn = above.filter((node) => !isMask(node));
  // none of the wave ahead at rest: two copies of one edge would thicken it
  const ahead = byHand ? round2(WAVE_AHEAD * Math.min(1, 5 * level * (1 - level))) : 0;

  return [
    ...masks,
    ...clipPaths,
    { tag: 'g', role: 'ahead', attrs: { opacity: ahead }, children: [clipped('u', still(belowDrawn))] },
    clipped('w', belowDrawn),
    clipped('v', aboveDrawn),
  ];
}
