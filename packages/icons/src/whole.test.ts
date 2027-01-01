import { describe, expect, it } from 'vitest';
import { ICON_MOTIONS } from './motions';
import { motionVars } from './motionCss';
import { iconNames, type IconName } from './paths';
import { iconPlan } from './plan';
import { iconParts } from './drawing';
import { parsePath, sample } from './geometry';
import type { IconNode } from './drawing';
import { middleOf, starsOf } from './whole';

const pointsOf = (name: IconName) => iconParts(name)!.flatMap(({ d }) => parsePath(d).flatMap((sub) => sample(sub, 16, 24)));

describe('where a whole icon moves about', () => {
  it('is the middle of what it draws', () => {
    expect(middleOf('home')).toEqual([12, 12]);
    expect(middleOf('play')[0]).toBeGreaterThan(12.5);
    expect(middleOf('watch')).toEqual([12, 12]);
    for (const name of iconNames) for (const v of middleOf(name)) expect(Math.abs(v - 12), name).toBeLessThan(4);
  });

  it('is given to the animations that turn or grow it, and only when it is not the middle of the box', () => {
    expect(motionVars({}, 'spin', 'play')['--kb-middle']).toMatch(/^[\d.]+% [\d.]+%$/);
    expect(motionVars({}, 'spin', 'home')).toEqual({});
    expect(motionVars({}, 'float', 'play')).toEqual({});
  });
});

describe("sparkle's stars", () => {
  it('keep clear of every line and of each other, near the icon', () => {
    const wrong: string[] = [];
    for (const name of iconNames) {
      const points = pointsOf(name);
      const stars = starsOf(name);
      stars.forEach(([x, y, radius], i) => {
        const room = Math.min(...points.map(([px, py]) => Math.hypot(px - x, py - y)));
        if (room < radius * 0.72 + 1) wrong.push(`${name}: star ${i} is ${room.toFixed(2)} from a line`);
        if (Math.hypot(x - 12, y - 12) > 16.01) wrong.push(`${name}: star ${i} is too far away`);
        for (const [ox, oy, other] of stars.slice(i + 1)) if (Math.hypot(ox - x, oy - y) < radius + other - 0.02) wrong.push(`${name}: two stars meet`);
      });
    }
    expect(wrong).toEqual([]);
  }, 30_000);
});

describe('own motions in solid', () => {
  it('never redraw a part that is filled: its dash would leave a jagged edge', () => {
    const wrong: string[] = [];
    const visit = (nodes: IconNode[], see: (n: IconNode) => void) => nodes.forEach((n) => (see(n), visit(n.children ?? [], see)));
    for (const name of iconNames) {
      const filled = new Set<number>();
      visit(iconPlan(name, { id: 't', variant: 'solid', effect: 'auto' })!, (n) => {
        const { fill } = n.attrs as { fill?: string };
        if (n.tag === 'path' && n.index !== undefined && fill && fill !== 'none') filled.add(n.index);
      });
      if (name === 'home') expect(filled.size).toBeGreaterThan(0);
      for (const move of ICON_MOTIONS[name].moves) {
        if ('dash' in move && move.dash && filled.has(move.part)) wrong.push(`${name}: part ${move.part}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
