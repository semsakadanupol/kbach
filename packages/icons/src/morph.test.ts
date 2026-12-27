// @vitest-environment node
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { iconNames, iconPlan, type IconNode, type IconVariant } from './index';
import { Morph, type Look } from './morph';
import { nodesText, svgFile } from './svgText';

const SIZE = 96;
const ROOT = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
const draw = async (nodes: IconNode[]) =>
  new Uint8Array(await sharp(Buffer.from(svgFile(ROOT, nodesText(nodes), { size: SIZE, color: '#000' }))).ensureAlpha().extractChannel(3).raw().toBuffer());
const apart = (a: Uint8Array, b: Uint8Array) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / 255 / (SIZE / 24) ** 2;
const icon = (l: Look) => draw(iconPlan(l.name, { id: 'i', variant: l.variant })!);
const look = (name: string, variant: IconVariant = 'outline'): Look => ({ name, variant });
const morph = (from: Look, to: Look) => {
  const m = new Morph('m', from);
  expect(m.change(to)).toBe(true);
  return m;
};

const PAIRS = [
  ['sun', 'moon'], ['menu', 'close'], ['plus', 'close'], ['play', 'pause'], ['arrow-right', 'arrow-down'], ['chevron-down', 'chevron-up'],
  ['lock', 'unlock'], ['eye', 'eye-off'], ['bell', 'bell-off'], ['volume', 'volume-off'], ['copy', 'check'], ['heart', 'star'],
  ['check-circle', 'x-circle'], ['toggle-off', 'toggle-on'], ['mic', 'mic-off'], ['folder', 'folder-open'], ['mail', 'mail-open'],
];

describe('morph', () => {
  it.each(['outline', 'solid', 'duotone'] as const)('starts as one icon and ends as the other, in %s', async (variant) => {
    // the pairs an app uses, and every icon to the next one in the set
    const all = [...PAIRS, ...iconNames.map((n, i) => [n, iconNames[(i + 1) % iconNames.length]])];
    const wrong: string[] = [];
    await Promise.all(
      all.map(async ([a, b]) => {
        const m = morph(look(a, variant), look(b, variant));
        const start = apart(await draw(m.at(0)), await icon(look(a, variant)));
        const end = apart(await draw(m.at(1)), await icon(look(b, variant)));
        // (a long curve drawn as many short lines differs a little at its edges)
        if (start > 1.7 || end > 1.7) wrong.push(`${a} → ${b}: off by ${start.toFixed(2)} at the start, ${end.toFixed(2)} at the end`);
        if (/NaN|undefined|Infinity/.test(JSON.stringify(m.at(0.5)))) wrong.push(`${a} → ${b}: a broken path`);
      }),
    );
    expect(wrong).toEqual([]);
  }, 60_000);

  it('fills an outline with water and drains it again, and turns back half way from where it is', async () => {
    const [outline, solid] = [look('heart'), look('heart', 'solid')];
    const ink = async (m: Morph, u: number) => (await draw(m.at(u))).reduce((s, v) => s + v, 0);
    const m = morph(outline, solid);
    expect(apart(await draw(m.at(0)), await icon(outline))).toBeLessThan(0.3);
    expect(apart(await draw(m.at(1)), await icon(solid))).toBeLessThan(0.3);
    const [low, mid, high] = [await ink(m, 0.3), await ink(m, 0.5), await ink(m, 0.7)];
    expect(low).toBeLessThan(mid);
    expect(mid).toBeLessThan(high);
    m.change(outline, 0.5);
    expect(await ink(m, 0)).toBeCloseTo(mid, -4);
    expect(apart(await draw(m.at(1)), await icon(outline))).toBeLessThan(0.3);
  });

  it('goes on from the shapes on screen when it is changed half way', async () => {
    const m = morph(look('sun'), look('moon'));
    const half = await draw(m.at(0.5));
    m.change(look('sun'), 0.5);
    expect(apart(await draw(m.at(0)), half)).toBeLessThan(1);
    expect(apart(await draw(m.at(1)), await icon(look('sun')))).toBeLessThan(1);
  });

  it('turns an arrow instead of bending it: its shaft keeps its length', () => {
    const m = morph(look('arrow-right'), look('arrow-down'));
    const shaft = m.at(0.5).flatMap((n) => n.children ?? [n]).filter((n) => n.tag === 'path')[0];
    const points = [...String(shaft.attrs.d).matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((p) => [Number(p[1]), Number(p[2])]);
    const [p, q] = [points[0], points[points.length - 1]];
    expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeCloseTo(15, 1);
  });

  it('slides a switch, and does not turn it', async () => {
    for (const variant of ['outline', 'solid'] as const) {
      const m = morph(look('toggle-on', variant), look('toggle-off', variant));
      const track = (u: number) => m.at(u).flatMap((n) => n.children ?? [n]).find((n) => n.tag === 'path' && n.attrs.stroke === 'currentColor')!.attrs.d;
      expect(track(0.5), variant).toBe(track(0));
    }
  });

  it('keeps what both icons have still', () => {
    const m = morph(look('eye'), look('eye-off'));
    const paths = (u: number) => m.at(u).flatMap((n) => (n.tag === 'g' ? n.children ?? [] : [])).map((n) => n.attrs.d);
    expect(paths(0.3)[0]).toBe(paths(0.7)[0]);
  });

  it('has nothing to do for the same look, or a name the set lacks', () => {
    const m = new Morph('m', look('sun'));
    expect(m.change(look('sun'))).toBe(false);
    expect(m.change(look('nope'))).toBe(false);
    expect(m.change(look('moon'))).toBe(false);
  });
});

describe('a change interrupted part way', () => {
  it.each(['outline', 'solid', 'duotone'] as const)('goes on from what is drawn, for every icon in %s', (variant) => {
    const broken: string[] = [];
    iconNames.forEach((name, i) => {
      const next = iconNames[(i + 1) % iconNames.length];
      for (const u of [0.2, 0.45, 0.9]) {
        try {
          const morph = new Morph('t', { name, variant });
          morph.change({ name: next, variant });
          morph.change({ name, variant }, u); // the pointer left
          morph.change({ name: next, variant }, u); // and came back
          for (const at of [0, 0.5]) if (/NaN|undefined|Infinity/.test(JSON.stringify(morph.at(at)))) throw new Error('not a number');
        } catch (e) {
          broken.push(`${name} to ${next} at ${u}: ${(e as Error).message}`);
        }
      }
    });
    expect(broken).toEqual([]);
  }, 60_000);
});
