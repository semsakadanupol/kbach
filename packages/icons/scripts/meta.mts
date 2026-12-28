// Writes src/meta.generated.ts from src/paths.ts: what each part of each icon is (for the
// duotone look), its job in solid, and how long it is (for drawing it on a phone). Run: npm run meta.
// paths.test.ts fails while the file is out of date.
import { writeFileSync } from 'node:fs';
import { ICON_PATHS } from '../src/paths.ts';
import { KIND_OVERRIDES } from '../src/kindOverrides.ts';
import { iconMeta } from '../src/geometry.ts';
import { SOLID_OVERRIDES } from '../src/solid.ts';
import { SOLID_PATHS } from '../src/solidPaths.ts';

const meta = iconMeta(ICON_PATHS, KIND_OVERRIDES, SOLID_OVERRIDES, SOLID_PATHS);
const key = (name: string) => (/^[a-z]+$/.test(name) ? name : `'${name}'`);
const kinds = Object.entries(meta).map(([name, m]) => `  ${key(name)}: '${m.kinds}',`).join('\n');
const jobs = Object.entries(meta).map(([name, m]) => `  ${key(name)}: '${m.jobs}${m.through.map((t, i) => t && `|${i}${t}`).join('')}',`).join('\n');
const lengths = Object.entries(meta).map(([name, m]) => `  ${key(name)}: [${m.lengths.join(', ')}],`).join('\n');
writeFileSync(
  new URL('../src/meta.generated.ts', import.meta.url),
  `// Made by \`npm run meta\` from paths.ts, kindOverrides.ts and solid.ts. Don't edit it by hand.
import type { IconName } from './paths';

/** Each part of each icon, one letter a part: b body, h hole, c cut, l line, s separate line, p separate piece (geometry.ts's classify says what each means). */
export const ICON_KINDS: Record<IconName, string> = {
${kinds}
};

/** Each part's length on the 24 grid, rounded up: a dash this long covers it. */
export const ICON_LENGTHS: Record<IconName, readonly number[]> = {
${lengths}
};

/** Each part's job in solid, one letter a part (geometry.ts's SOLID_JOBS), then for each divider a |, its part's place, and the lines that run it through the edge. */
export const ICON_SOLID: Record<IconName, string> = {
${jobs}
};
`,
);
console.log('meta.generated.ts: ' + Object.keys(meta).length + ' icons');
