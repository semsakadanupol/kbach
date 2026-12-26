// Writes src/brands.generated.ts and BRANDS.md from src/brandList.ts, src/brandDrawn.ts,
// simple-icons and @iconify-json/logos (both CC0): each brand logo's path, title and color, its
// full-color logo where there is one, and each one's license and brand guidelines. Run:
// npm run brands (after changing the list, or updating either set). brands.test.ts fails while
// the files are out of date.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import * as simpleIcons from 'simple-icons';
import { BRAND_ART, BRAND_HEX, BRAND_LIST } from '../src/brandList.ts';
import { BRAND_DRAWN } from '../src/brandDrawn.ts';
import { brandFiles } from '../src/brandSource.ts';

const require = createRequire(import.meta.url);
// simple-icons doesn't export its package.json: read the one beside its main file
const version = JSON.parse(readFileSync(join(dirname(require.resolve('simple-icons')), 'package.json'), 'utf8')).version;
const logos = require('@iconify-json/logos/icons.json');
const logosVersion = require('@iconify-json/logos/package.json').version;
const { generated, notice } = brandFiles(BRAND_LIST, Object.values(simpleIcons), version, {
  logos,
  version: logosVersion,
  art: BRAND_ART,
  drawn: BRAND_DRAWN,
  hex: BRAND_HEX,
});
writeFileSync(new URL('../src/brands.generated.ts', import.meta.url), generated);
writeFileSync(new URL('../BRANDS.md', import.meta.url), notice);
const count = BRAND_LIST.reduce((n, g) => n + Object.keys(g.brands).length, 0);
console.log(`brands.generated.ts and BRANDS.md: ${count} brands, ${Object.keys(BRAND_ART).length + Object.keys(BRAND_DRAWN).length} in full color, simple-icons ${version}, @iconify-json/logos ${logosVersion}`);
