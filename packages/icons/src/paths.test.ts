import { describe, it, expect } from 'vitest';
import { ICON_PATHS, type IconName, iconNames, iconGroups, ICON_KINDS } from './index';
import { ICON_LENGTHS, ICON_SOLID } from './meta.generated';
import { SOLID_DETAILS, SOLID_PATHS, SOLID_SEAMS } from './solidPaths';
import { classify, iconMeta, parsePath, sample, solidJobs, splitPath, subpathLength } from './geometry';
import { SOLID_OVERRIDES } from './solid';
import { KIND_OVERRIDES } from './kindOverrides';

/** Every point a path's commands end on, absolute. Enough to check an icon stays inside its box. */
const endPoints = (d: string) =>
  parsePath(d).flatMap((sub) => [sub.start, ...sub.segments.map((s) => s.to)]);

describe('the icon set', () => {
  it('has more than 550 names in kebab case, each with a path', () => {
    expect(iconNames.length).toBeGreaterThanOrEqual(550);
    for (const name of iconNames) {
      expect(name).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(ICON_PATHS[name]).toMatch(/^M[\d\s.,MLHVCSQTAZlhvcsqtaz-]+$/);
    }
  });

  it('starts every part with an absolute M (no relative m), so a part is a split on M', () => {
    for (const name of iconNames) {
      expect(ICON_PATHS[name], name).not.toMatch(/m/);
      expect(splitPath(ICON_PATHS[name]).length, name).toBe(parsePath(ICON_PATHS[name]).length);
    }
  });

  it('keeps every icon inside its 24 box, off the very edge', () => {
    for (const name of iconNames) {
      for (const [x, y] of endPoints(ICON_PATHS[name])) {
        expect(x, name + ' x').toBeGreaterThanOrEqual(1.5);
        expect(x, name + ' x').toBeLessThanOrEqual(22.5);
        expect(y, name + ' y').toBeGreaterThanOrEqual(1.5);
        expect(y, name + ' y').toBeLessThanOrEqual(22.5);
      }
    }
  });

  it('puts every icon in exactly one group, in the order of the list', () => {
    const grouped = iconGroups.flatMap((g) => g.icons);
    expect(grouped).toEqual(iconNames);
  });
});

describe('solidJobs', () => {
  const box = 'M4 4h16v16H4z';
  const jobs = (d: string, override?: string) => solidJobs(d, classify(d), override);

  it('tells a divider from a detail by its ends', () => {
    expect(jobs(box + 'M4 10h16')).toEqual({ jobs: 'FD', through: ['', 'M4 10L2.7 10M20 10L21.3 10'] });
    expect(jobs(box + 'M8 10h8')).toEqual({ jobs: 'FN', through: ['', ''] });
    // one free end: a detail
    expect(jobs(box + 'M4 10h8').jobs).toBe('FN');
    // slantwise through the edge: a plain run (l), its mouth can't be rounded
    expect(jobs(box + 'M4 8L20 16').through[1]).toMatch(/^M4 8l.*M20 16l/);
    // a line that ends on another divider runs through only at the edge
    expect(jobs(box + 'M4 10h16M12 10v10')).toEqual({ jobs: 'FDD', through: ['', 'M4 10L2.7 10M20 10L21.3 10', 'M12 20L12 21.3'] });
  });

  it('makes a small closed shape a hole and a big one a ring', () => {
    const circle = (r: number) => `M${12 - r} 12a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 -${2 * r} 0`;
    expect(jobs(box + circle(1.75)).jobs).toBe('FH');
    expect(jobs(box + circle(3.5)).jobs).toBe('FE');
  });

  it('draws the lines beside a body, and all of an icon without one', () => {
    expect(jobs(box + 'M2 22h20').jobs).toBe('FL');
    expect(jobs('M4 12h16M12 4v16').jobs).toBe('LL');
    // a dot alone is a line's end
    expect(jobs('M11.4 12a.6 .6 0 1 0 1.2 0a.6 .6 0 1 0 -1.2 0').jobs).toBe('L');
  });

  it('takes a hint for one part and works the rest out', () => {
    expect(jobs(box + 'M4 10h16', '.N').jobs).toBe('FN');
  });

  it('draws parts again only for icons that exist, in places they have', () => {
    for (const [name, drawn] of Object.entries(SOLID_PATHS)) {
      expect(iconNames, name).toContain(name);
      const parts = splitPath(ICON_PATHS[name as IconName]);
      for (const [i, d] of Object.entries(drawn)) {
        expect(parts[Number(i)], `${name} ${i}`).toBeDefined();
        expect(d, `${name} ${i} is the outline's`).not.toBe(parts[Number(i)]);
      }
    }
  });

  it('gives a detail only to a part that solid fills, as open lines and dots inside it', () => {
    for (const [name, [part, d]] of Object.entries(SOLID_DETAILS)) {
      expect(iconNames, name).toContain(name);
      expect(ICON_SOLID[name as IconName][part], name).toMatch(/[FP]/);
      expect(d, name).toMatch(/^M/);
      expect(d, name).not.toMatch(/z/i);
      const body = parsePath(SOLID_PATHS[name as IconName]?.[part] ?? splitPath(ICON_PATHS[name as IconName])[part])[0];
      const xs = sample(body).map((p) => p[0]);
      const ys = sample(body).map((p) => p[1]);
      for (const [x, y] of parsePath(d).flatMap((sub) => sample(sub))) {
        // an edge of 1.5 is left all round, so the cut never opens the silhouette
        expect(x, name).toBeGreaterThan(Math.min(...xs) + 1.5);
        expect(x, name).toBeLessThan(Math.max(...xs) - 1.5);
        expect(y, name).toBeGreaterThan(Math.min(...ys) + 1.5);
        expect(y, name).toBeLessThan(Math.max(...ys) - 1.5);
      }
    }
  });

  it('gives a seam only to an icon solid fills, as open lines in the drawing', () => {
    for (const [name, [part, d]] of Object.entries(SOLID_SEAMS)) {
      expect(iconNames, name).toContain(name);
      expect(ICON_SOLID[name as IconName].split('|')[0], name).toMatch(/[FP]/);
      expect(splitPath(ICON_PATHS[name as IconName])[part], name).toBeDefined();
      expect(d, name).toMatch(/^M/);
      expect(d, name).not.toMatch(/z/i);
      for (const [x, y] of parsePath(d).flatMap((sub) => sample(sub))) {
        expect(Math.min(x, y), name).toBeGreaterThan(1.5);
        expect(Math.max(x, y), name).toBeLessThan(22.5);
      }
    }
  });

  it('has hints only where they change something, for icons that exist', () => {
    for (const [name, hint] of Object.entries(SOLID_OVERRIDES)) {
      expect(iconNames, name).toContain(name);
      const d = ICON_PATHS[name as IconName];
      const kinds = KIND_OVERRIDES[name as IconName] ?? classify(d);
      const drawn = SOLID_PATHS[name as IconName];
      expect(solidJobs(d, kinds, hint, drawn).jobs, name + "'s hint is what it would be anyway").not.toBe(solidJobs(d, kinds, undefined, drawn).jobs);
    }
  });
});

describe('meta.generated.ts', () => {
  it('is what `npm run meta` makes of paths.ts now (run it after changing an icon)', () => {
    const meta = iconMeta(ICON_PATHS, KIND_OVERRIDES, SOLID_OVERRIDES, SOLID_PATHS);
    for (const name of iconNames) {
      expect(ICON_KINDS[name], name).toBe(meta[name].kinds);
      expect(ICON_LENGTHS[name], name).toEqual(meta[name].lengths);
      expect(ICON_SOLID[name], name).toBe(meta[name].jobs + meta[name].through.map((t, i) => t && `|${i}${t}`).join(''));
    }
    expect(Object.keys(ICON_KINDS)).toEqual(iconNames);
  });

  it('has one kind for each part, from the six letters', () => {
    for (const name of iconNames) {
      expect(ICON_KINDS[name], name).toMatch(/^[bhclsp]+$/);
      expect(ICON_KINDS[name].length, name).toBe(splitPath(ICON_PATHS[name]).length);
    }
  });

  it('overrides only icons that exist, with the right number of letters', () => {
    for (const [name, kinds] of Object.entries(KIND_OVERRIDES)) {
      expect(iconNames, name).toContain(name);
      expect(kinds!.length, name).toBe(splitPath(ICON_PATHS[name as keyof typeof ICON_PATHS]).length);
    }
  });
});

describe('geometry', () => {
  it('tells a body from what is inside it', () => {
    expect(classify(ICON_PATHS['check-circle'])).toBe('bc'); // a circle, and a check in it
    expect(classify(ICON_PATHS.settings)).toBe('bh'); // a gear, and its middle
    expect(classify(ICON_PATHS.info)).toBe('bcc'); // a circle, its line and its dot
    expect(classify(ICON_PATHS.layout)).toBe('bcc'); // lines that end on the frame are inside it
    expect(classify(ICON_PATHS['arrow-right'])).toBe('ll');
    expect(classify(ICON_PATHS['more-horizontal'])).toBe('bbb'); // dots on their own are bodies
  });

  it('measures a part the way a dash needs it', () => {
    const circle = parsePath('M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0')[0];
    expect(subpathLength(circle)).toBeCloseTo(2 * Math.PI * 9, 1);
    expect(subpathLength(parsePath('M5 12h14')[0])).toBe(14);
    // the generated lengths are never short of the part
    expect(ICON_LENGTHS.circle[0]).toBeGreaterThan(2 * Math.PI * 9);
  });
});
