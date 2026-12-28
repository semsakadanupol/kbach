// @vitest-environment node
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { iconNames } from './index';
import { ICON_KINDS, ICON_SOLID } from './meta.generated';
import { SOLID_PATHS } from './solidPaths';
import { iconSvg } from './svg';

// Solid is the outline, filled: the same shape in the same place. Both are drawn, everything the
// outline encloses is filled in, and the two silhouettes compared.
const SIZE = 120;
const UNIT = SIZE / 24;

async function ink(name: string, variant: 'outline' | 'solid') {
  // black on nothing: the drawing is its alpha
  const svg = iconSvg(name as never, { variant, size: SIZE })!.replace('<svg ', '<svg color="#000" ');
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return Uint8Array.from({ length: SIZE * SIZE }, (_, i) => (data[i * info.channels + 3] > 127 ? 1 : 0));
}

/** Each pixel within `r` units of the drawing. */
function near(a: Uint8Array, r: number) {
  const reach = Math.ceil(r * UNIT);
  const out = new Uint8Array(a.length);
  a.forEach((on, i) => {
    if (!on) return;
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const x = (i % SIZE) + dx;
        const y = Math.floor(i / SIZE) + dy;
        if (x >= 0 && y >= 0 && x < SIZE && y < SIZE && dx * dx + dy * dy <= reach * reach) out[y * SIZE + x] = 1;
      }
    }
  });
  return out;
}

const missing = (a: Uint8Array, b: Uint8Array) => a.reduce((n, on, i) => n + (on && !b[i] ? 1 : 0), 0) / (UNIT * UNIT);

/** The box around a drawing, on the 24 grid: left, top, right, bottom. */
function box(a: Uint8Array) {
  let [l, t, r, b] = [SIZE, SIZE, 0, 0];
  a.forEach((on, i) => {
    if (!on) return;
    const x = i % SIZE;
    const y = Math.floor(i / SIZE);
    [l, t, r, b] = [Math.min(l, x), Math.min(t, y), Math.max(r, x), Math.max(b, y)];
  });
  return [l, t, r, b].map((v) => v / UNIT);
}

/** What a drawing covers: its ink and everything the ink closes in. */
function filled(a: Uint8Array) {
  const out = new Uint8Array(a.length).fill(1);
  const todo = Array.from({ length: SIZE }, (_, i) => [i, (SIZE - 1) * SIZE + i, i * SIZE, i * SIZE + SIZE - 1]).flat();
  while (todo.length) {
    const i = todo.pop()!;
    if (!out[i] || a[i]) continue;
    out[i] = 0;
    const x = i % SIZE;
    if (x > 0) todo.push(i - 1);
    if (x < SIZE - 1) todo.push(i + 1);
    if (i >= SIZE) todo.push(i - SIZE);
    if (i < a.length - SIZE) todo.push(i + SIZE);
  }
  return out;
}

describe('solid', () => {
  it("has every icon's outline shape: the same size and place, nothing drawn outside it", async () => {
    const wrong: string[] = [];
    await Promise.all(
      iconNames.map(async (name) => {
        const [outline, solid] = await Promise.all([ink(name, 'outline'), ink(name, 'solid')]);
        // solid's lines reach a little further than the outline's
        const [a, b] = [box(outline), box(solid)];
        if (a.some((v, i) => Math.abs(v - b[i]) > 0.65)) wrong.push(`${name}: box ${a} is ${b}`);
        // a part drawn again for solid has its own shape, in the same box
        if (name in SOLID_PATHS) return;
        // what the outline draws is there in solid, or beside it where solid cuts it out
        // (half a square unit is where two cuts cross; a hole takes its line with it)
        const lost = missing(outline, near(solid, 1.4));
        if (lost > 0.5 && !ICON_SOLID[name].split('|')[0].includes('H')) wrong.push(`${name}: ${lost.toFixed(1)} of the outline is missing`);
        // a gap around a part on top opens the outline, so only the others can be filled in. The
        // holes in solid are its own: a hole, a window or lines that close (a lock's shackle)
        const [jobs] = ICON_SOLID[name].split('|');
        if (!jobs.includes('F') || /[SP]/.test(jobs) || /[sp]/.test(ICON_KINDS[name])) return;
        const shape = filled(outline);
        const outside = missing(solid, near(shape, 0.5));
        if (outside > 0.3) wrong.push(`${name}: ${outside.toFixed(1)} is drawn outside the outline`);
      }),
    );
    expect(wrong).toEqual([]);
  }, 60_000);
});

describe('joins', () => {
  it('stay visible in solid: a gap where two parts of the outline meet', async () => {
    // a point in the middle of each gap
    const joins = [
      ['siren', 12, 15], ['stamp', 12, 11.5], ['toilet', 7.25, 10], ['sneaker', 8, 15.25], ['mushroom', 12, 15.5], ['trash', 7, 8.25], ['rice-bowl', 12, 10.5],
      ['temple', 12, 15.25], ['cash-register', 12, 14.5], ['chair', 12, 11], ['pawn', 12, 9.75], ['pawn', 12, 15.75], ['rocket', 6.4, 16],
    ] as const;
    for (const [name, x, y] of joins) {
      const drawn = await ink(name, 'solid');
      expect(drawn[Math.round(y * UNIT) * SIZE + Math.round(x * UNIT)], name).toBe(0);
    }
  });
});

describe('doors', () => {
  it('stand open at the bottom in every look', async () => {
    for (const name of ['home', 'store', 'building', 'hospital', 'school', 'castle'] as const) {
      for (const variant of ['outline', 'solid', 'duotone'] as const) {
        const { data, info } = await sharp(Buffer.from(iconSvg(name, { variant, size: 240, color: '#000' })!)).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true });
        // the middle of the doorway, down to the bottom of the picture
        for (let y = 200; y < 240; y++) expect(data[y * info.width + 120], `${name}, ${variant}, at ${y / 10}`).toBe(0);
      }
    }
  });
});
