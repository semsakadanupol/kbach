import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ICON_FILLS, fillFront } from './fills';
import { iconGroups, type IconName } from './paths';
import { iconPlan } from './plan';
import { nodesText } from './svgText';
import { waterPlan } from './water';
import type { IconNode } from './drawing';

const names = iconGroups.flatMap((group) => group.icons) as IconName[];
const LEVELS = [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1];

const multiply = (m: number[], n: number[]) => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

/** What a CSS transform from fronts.ts comes to, as a matrix. */
function cssMatrix(css: string, level: number, flow: number): number[] {
  const sums = css
    .replace(/var\(--kb-level,[01]\)/g, `(${level})`)
    .replace(/var\(--kb-flow,0\)/g, `(${flow})`)
    .replace(/calc|deg/g, '')
    .replace(/%/g, '*24/100');
  return sums
    .split(/ (?=translate|rotate|scale)/)
    .map((step) => {
      const [, name, args] = /^(\w+)\((.*)\)$/.exec(step)!;
      const [x, y] = args.split(',').map((sum) => Number(new Function(`return ${sum}`)()));
      if (name === 'translate') return [1, 0, 0, 1, x, y];
      if (name === 'scale') return [x, 0, 0, y ?? x, 0, 0];
      const angle = (x * Math.PI) / 180;
      return [Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0];
    })
    .reduce(multiply);
}

/** The furthest any corner of the icon is from where it should be. */
const drift = (m: number[], n: number[]) =>
  Math.max(...[[0, 0], [24, 0], [0, 24], [24, 24]].map(([x, y]) =>
    Math.hypot((m[0] - n[0]) * x + (m[2] - n[2]) * y + m[4] - n[4], (m[1] - n[1]) * x + (m[3] - n[3]) * y + m[5] - n[5]),
  ));

describe("each icon's fill", () => {
  it('is in the table, once', () => {
    const source = readFileSync(resolve(import.meta.dirname, 'fills.ts'), 'utf8');
    const rows = [...source.matchAll(/^ {2}\[.*, '([a-z0-9 -]+)'\],\r?$/gm)].flatMap((row) => row[1].split(' '));
    expect([...rows].sort()).toEqual([...names].sort());
    expect(Object.keys(ICON_FILLS)).toHaveLength(names.length);
  });

  it('is water only for what holds a liquid, floats or flows, and no one fill is everywhere', () => {
    const edges = names.map((name) => ICON_FILLS[name]).filter((fill) => fill.kind === 'go' && fill.edge === 'water');
    expect(edges.length).toBeLessThan(names.length / 10);
    const sharing = new Map<string, number>();
    for (const name of names) {
      const key = JSON.stringify(ICON_FILLS[name]);
      sharing.set(key, (sharing.get(key) ?? 0) + 1);
    }
    expect(sharing.size).toBeGreaterThan(100);
    expect(Math.max(...sharing.values())).toBeLessThan(names.length / 15);
  });

  it('leaves the drawing where it is: each move is taken back', () => {
    const moved = names.filter((name) => {
      const { place, ahead } = fillFront(name);
      return [place, ahead].some((p) =>
        LEVELS.some((level) => drift(multiply(p.at(level, level), p.undoneAt(level, level)), [1, 0, 0, 1, 0, 0]) > 0.01),
      );
    });
    expect(moved).toEqual([]);
  });

  it('is the same in CSS as in the matrix a phone gets', () => {
    const apart = names.filter((name) => {
      const { place, ahead } = fillFront(name);
      return [place, ahead].some((p) =>
        LEVELS.some((level) => {
          const undone = p.undoneAt(level, 0.3);
          // (a small shape is undone by up to hundreds of times, and its rounding with it)
          const enlarged = Math.max(1, ...undone.slice(0, 4).map(Math.abs));
          return (
            drift(cssMatrix(p.css(0), level, 0.3), p.at(level, 0.3)) > 0.01 ||
            drift(cssMatrix(p.undoneCss(0), level, 0.3), undone) / enlarged > 0.05
          );
        }),
      );
    });
    expect(apart).toEqual([]);
  });

  it('has no lengths in px in its CSS: on a zoomed page Safari zooms them twice', () => {
    const inPx = names.filter((name) => {
      const { place, ahead } = fillFront(name);
      return [place, ahead].some((p) => (p.css(0) + p.undoneCss(0)).includes('px'));
    });
    expect(inPx).toEqual([]);
  });

  it('starts as one look, ends as the other, and is well between them halfway', async () => {
    const pixels = async (nodes: IconNode[] = []) => {
      const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="#000" ' +
        `color="#000" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${nodesText(nodes)}</svg>`;
      const data = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
      return data.filter((_, i) => i % 4 === 3);
    };
    const difference = (a: Uint8Array, b: Uint8Array) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / 255;

    const wrong = await Promise.all(
      names.map(async (name) => {
        const solid = iconPlan(name, { id: 's', variant: 'solid' })!;
        const outline = iconPlan(name, { id: 'o' })!;
        const at = (level: number) => pixels(waterPlan(name, solid, outline, 'w', 0, level, level));
        const [filled, lines, empty, half, full] = await Promise.all([pixels(solid), pixels(outline), at(0), at(0.5), at(1)]);
        const body = difference(filled, lines);
        const isHalf = body < 100 || (difference(half, lines) > body * 0.1 && difference(half, filled) > body * 0.05);
        // (in pixels, of 48 × 48)
        return difference(empty, lines) < 3 && difference(full, filled) < 3 && isHalf ? '' : name;
      }),
    );
    expect(wrong.filter(Boolean)).toEqual([]);
  }, 30_000);
});
