// The CommonJS build of dist/postcss-plugin.js exports `{ default: kbachPostcss }`, but PostCSS
// config loaders (Next.js's among them) `require()` it and want the plugin function itself: webpack
// fails with "[object Object] is not a PostCSS plugin", Turbopack does nothing. This makes
// `module.exports` the function. tsup's `cjsInterop` option doesn't do it for this entry.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const distDir = join(dirname(fileURLToPath(import.meta.url)), '../dist');
const path = join(distDir, 'postcss-plugin.js');
const original = readFileSync(path, 'utf-8');

if (!/module\.exports\s*=\s*__toCommonJS\(/.test(original)) {
  throw new Error(`${path} doesn't end in the expected __toCommonJS(...) shape — tsup's output format changed, update this script.`);
}

writeFileSync(path, `${original}\nmodule.exports = module.exports.default;\n`);
