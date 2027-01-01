// Builds the editor's completion list: every class name and variant worth suggesting.
//
// The names come from the engine itself, so a new utility appears here by itself: each word its
// source matches on (`"absolute"`, `"squircle"`), alone and after each prefix that takes a value
// (`VALUE_PREFIXES` in parser.rs). Only what the built engine resolves is kept. Numbers, and values
// made of parts (`safe-or-4`), are listed below. Colors are left out: the editor completes them from
// the project's theme.
//
// Usage: node generate-vocabulary.mjs <output path>, after building core-engine.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const coreEngine = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'core-engine');
// require(): wasm-pack's Node build is CommonJS.
const { generate_css } = createRequire(import.meta.url)(join(coreEngine, 'dist-node', 'kbach_core_engine.js'));

const outputArg = process.argv[2];
if (!outputArg) {
  console.error('Usage: node generate-vocabulary.mjs <output-path>');
  process.exit(1);
}

const readCode = (path) => readFileSync(path, 'utf-8').replace(/^\s*\/\/.*$/gm, '');
const resolversDir = join(coreEngine, 'src', 'resolvers');
const resolvers = readdirSync(resolversDir).map((file) => readCode(join(resolversDir, file))).join('\n');
const words = [...new Set([...resolvers.matchAll(/"(@?[a-z0-9][a-z0-9.-]*)"/g)].map((m) => m[1]))];

const prefixList = readCode(join(coreEngine, 'src', 'parser.rs')).split('VALUE_PREFIXES: &[&str] = &[')[1]?.split('];')[0] ?? '';
const prefixes = [...prefixList.matchAll(/"([a-z-]+)-"/g)].map((m) => m[1]);
if (prefixes.length < 200) throw new Error('VALUE_PREFIXES not found in parser.rs');

const THEME_JSON = JSON.stringify({
  colors: {},
  spacing: {},
  screens: { sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536 },
  darkMode: 'media',
  container: {},
});
const engineResolves = (token) => JSON.parse(generate_css(token, THEME_JSON)).rules.length > 0;

// ── Words ───────────────────────────────────────────────────────────────────

// The engine passes any word on to `cursor`, so its real values are listed.
const CURSORS = [
  'auto', 'default', 'pointer', 'wait', 'text', 'move', 'help', 'not-allowed', 'none', 'context-menu', 'progress', 'cell', 'crosshair',
  'vertical-text', 'alias', 'copy', 'no-drop', 'grab', 'grabbing', 'all-scroll', 'col-resize', 'row-resize', 'n-resize', 'e-resize',
  's-resize', 'w-resize', 'ne-resize', 'nw-resize', 'se-resize', 'sw-resize', 'ew-resize', 'ns-resize', 'nesw-resize', 'nwse-resize',
  'zoom-in', 'zoom-out',
];
// The engine takes `auto` and `full` on the whole spacing scale; CSS has no `padding: auto`.
const NO_AUTO = /^(p[xytrblse]?|pbs|pbe|scroll-p.*|gap.*|border-spacing.*|indent|space-.|translate.*|rounded.*|animate-distance)$/;
const NO_FULL = /^(gap.*|border-spacing.*|space-.)$/;

const candidates = new Set(words);
for (const prefix of prefixes) {
  if (prefix === 'cursor') continue;
  for (const word of words) {
    // a number needs its utility's own list; `2xl` and `3xs` are words
    if (!/^([a-z]|\dx[ls]$)/.test(word)) continue;
    if ((word === 'auto' && NO_AUTO.test(prefix)) || (word === 'full' && NO_FULL.test(prefix))) continue;
    candidates.add(`${prefix}-${word}`);
  }
}
for (const cursor of CURSORS) candidates.add(`cursor-${cursor}`);

// ── Numbers, and values made of parts ───────────────────────────────────────

const add = (utilities, values) => {
  for (const utility of utilities) for (const value of values) candidates.add(`${utility}-${value}`);
};
const list = (text) => text.split(' ');

// Tailwind's spacing steps: the numbers people reach for.
const STEPS = list('0 0.5 1 1.5 2 2.5 3 3.5 4 5 6 7 8 9 10 11 12 14 16 20 24 28 32 36 40 44 48 52 56 60 64 72 80 96');
const FRACTIONS = list('1/2 1/3 2/3 1/4 2/4 3/4 1/5 2/5 3/5 4/5 1/6 5/6 1/12 5/12 7/12 11/12');
const PERCENTS = list('0 5 10 15 20 25 30 35 40 45 50 55 60 65 70 75 80 85 90 95 100');
const TIMES = list('0 75 100 150 200 300 500 700 1000');

const PADDINGS = list('p px py pt pr pb pl');
const MARGINS = list('m mx my mt mr mb ml');
const GAPS = list('gap gap-x gap-y');
const INSETS = list('inset inset-x inset-y top right bottom left');
const SIZES = list('w h min-w max-w min-h max-h size basis inline block min-inline max-inline min-block max-block');

add([...PADDINGS, ...MARGINS, ...GAPS, ...INSETS, ...SIZES], STEPS);
add(list('ps pe pbs pbe ms me mbs mbe start end inset-s inset-e space-x space-y translate translate-x translate-y scroll-m scroll-mt scroll-mb scroll-p scroll-pt scroll-pb indent border-spacing leading'), STEPS);
add([...MARGINS, ...INSETS, 'translate-x', 'translate-y'].map((u) => `-${u}`), list('0.5 1 2 3 4 5 6 8 10 12 16 20 24'));
add([...INSETS, 'start', 'end', ...SIZES, 'translate-x', 'translate-y', '-translate-x', '-translate-y'], FRACTIONS);

add(list('opacity backdrop-opacity'), PERCENTS);
add(list('from via to'), PERCENTS.map((n) => `${n}%`));
add(list('mask-t mask-r mask-b mask-l mask-x mask-y mask-radial mask-linear mask-conic').flatMap((u) => [`${u}-from`, `${u}-to`]), PERCENTS.map((n) => `${n}%`));
add(list('scale scale-x scale-y scale-z animate-scale zoom'), list('0 50 75 90 95 100 105 110 125 150'));
add(list('rotate -rotate rotate-x rotate-y rotate-z skew skew-x skew-y -skew-x -skew-y hue-rotate backdrop-hue-rotate'), list('0 1 2 3 6 12 15 30 45 60 90 180'));
add(list('brightness contrast saturate backdrop-brightness backdrop-contrast backdrop-saturate'), list('0 50 75 90 95 100 105 110 125 150 200'));
add(list('grayscale invert sepia backdrop-grayscale backdrop-invert backdrop-sepia'), list('0 50 100'));
add(list('perspective'), list('250 500 750 1000'));
add(list('z order'), list('0 1 2 3 4 5 10 20 30 40 50'));
add(list('-z -order'), list('1 10'));
add(list('border border-x border-y border-t border-r border-b border-l border-s border-e divide-x divide-y ring ring-offset outline outline-offset decoration underline-offset stroke text-stroke'), list('0 1 2 4 8'));
add(list('text-stroke stroke-width'), list('0.5 1 1.5 2 3 6'));
add(list('flex grow shrink'), list('0 1 2 3'));
add(list('line-clamp columns grid-cols grid-rows col-span row-span'), list('1 2 3 4 5 6 7 8 9 10 11 12'));
add(list('col-start col-end row-start row-end'), list('1 2 3 4 5 6 7 8 9 10 11 12 13'));
add(list('tab'), list('2 4 8'));
add(['aspect'], list('1/1 3/2 2/3 4/3 3/4 16/9 9/16 21/9'));
add(list('bg-linear-to bg-gradient-to'), list('t tr r br b bl l tl'));
add(list('duration delay animate-delay -animate-delay stagger stagger-reverse'), [...TIMES, '50']);
add(['animate-duration'], [...TIMES.slice(1), '1500', '2000', '3000', '5000']);
add(['animate-repeat'], list('1 2 3 4 5'));
add(['animate-distance'], list('1 2 4 6 8 12 16 24'));

// Lengths that follow the device.
const SAFE = ['safe', ...list('2 4 6 8').flatMap((n) => [`safe-or-${n}`, `safe-offset-${n}`])];
add([...PADDINGS, ...MARGINS, ...INSETS, 'scroll-pt', 'scroll-pb'], SAFE);
add(list('h min-h max-h'), list('screen-safe dvh-safe svh-safe lvh-safe safe-top safe-bottom'));
add([...PADDINGS, ...MARGINS, ...GAPS, 'size', 'w', 'h'], list('4 6 8 10 12 16 20 24 32 4/8 4/12 8/16 8/24 16/32').map((v) => `fluid-${v}`));
add(['text-fluid', 'text-fluid-cq'], list('xs sm base lg xl 2xl 3xl 4xl 5xl 6xl 7xl 8xl 9xl'));
add(list('grid-cols-fit grid-cols-fill grid-rows-fit grid-rows-fill'), list('24 32 40 48 56 64 72 80 96 xs sm md'));
add(list('corner-t corner-r corner-b corner-l corner-tl corner-tr corner-bl corner-br'), list('round squircle bevel scoop notch square'));
for (const name of list('@container @container-size @container-normal @container-scroll-state')) candidates.add(name);

// `group` and `peer` only mark an element, so they have no CSS of their own.
const utilities = ['group', 'peer', 'not-prose', ...[...candidates].filter(engineResolves)];

// ── Variants ────────────────────────────────────────────────────────────────

const STATES = [
  'hover', 'focus', 'focus-visible', 'focus-within', 'active', 'visited', 'target', 'disabled', 'enabled', 'checked', 'indeterminate',
  'default', 'required', 'optional', 'valid', 'invalid', 'user-valid', 'user-invalid', 'in-range', 'out-of-range', 'placeholder-shown',
  'autofill', 'read-only', 'open', 'inert', 'empty', 'first', 'last', 'only', 'odd', 'even', 'first-of-type', 'last-of-type', 'only-of-type',
  'fullscreen', 'popover-open', 'aria-busy', 'aria-checked', 'aria-disabled', 'aria-expanded', 'aria-hidden', 'aria-pressed', 'aria-readonly',
  'aria-required', 'aria-selected',
];
const SCREENS = ['sm', 'md', 'lg', 'xl', '2xl'];
const VARIANTS = [
  ...STATES,
  ...STATES.flatMap((state) => ['group', 'peer', 'not', 'has', 'in'].map((wrap) => `${wrap}-${state}`)),
  ...SCREENS.flatMap((s) => [s, `max-${s}`]),
  ...['xs', ...SCREENS, '3xl', '4xl', '5xl', '6xl', '7xl'].flatMap((s) => [`@${s}`, `@max-${s}`]),
  'dark', 'not-dark', 'starting', 'motion-safe', 'motion-reduce', 'contrast-more', 'contrast-less', 'forced-colors', 'inverted-colors', 'noscript', 'print',
  'portrait', 'landscape', 'pointer-fine', 'pointer-coarse', 'pointer-none', 'any-pointer-fine', 'any-pointer-coarse', 'any-pointer-none', 'rtl', 'ltr',
  'before', 'after', 'placeholder', 'selection', 'marker', 'file', 'backdrop', 'first-line', 'first-letter', 'details-content', '*', '**',
  'stuck', 'stuck-top', 'stuck-right', 'stuck-bottom', 'stuck-left', 'snapped', 'snapped-x', 'snapped-y',
  'scrollable', 'scrollable-top', 'scrollable-right', 'scrollable-bottom', 'scrollable-left',
];
const modifiers = [...new Set(VARIANTS)].map((variant) => `${variant}:`).filter((modifier) => engineResolves(`${modifier}flex`));

const output = `// Generated by Kbach — do not edit.
// Regenerate: npm run generate:vocabulary (its script says where the names come from).
export const MODIFIERS: string[] = ${JSON.stringify(modifiers.sort(), null, 2)};

export const BASE_UTILITIES: string[] = ${JSON.stringify(utilities.sort(), null, 2)};
`;

const outputPath = join(process.cwd(), outputArg);
mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, output);
console.log(`Wrote ${outputArg}: ${modifiers.length} variants, ${utilities.length} utilities`);
