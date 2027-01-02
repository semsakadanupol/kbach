import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { writeFileAtomic } from './fsAtomic';

/**
 * Kbach's rules for AI assistants, which learned Tailwind, not Kbach (its 50–950 shades, for one).
 * `init` and `kbach ai` write them into the project's AI instruction files.
 *
 * The one source: scripts/sync-ai-rules.mjs copies them into each package's llms.txt.
 */
export const AI_RULES = String.raw`Kbach rules. Follow them in every class you write.

1. Color shades go from 1 (lightest) to 12 (darkest). Never use 50 to 950.
   Convert: 50→1 100→2 200→3 300→4 400→5 500→6 600→7 700→8 800→9 900→10 950→11.
   Write bg-blue-6, text-gray-11, border-slate-3. Never bg-blue-500.
2. Color families: amber blue cyan emerald fuchsia gray green indigo lime
   mauve mist neutral olive orange pink purple red rose sky slate stone taupe
   teal violet yellow zinc. Single colors: white black transparent current
   gold silver bronze copper coal.
3. Every other class follows Tailwind CSS v4.3 names and values: spacing in
   steps of 4px (p-4 is 16px), variants such as hover:, md: and dark:,
   values in square brackets, a slash for opacity (bg-black/50).
   Gradients: bg-linear-to-r from-* via-* to-*.
   Write a variant once for several classes: hover:(bg-blue-7 shadow-lg)
   is hover:bg-blue-7 hover:shadow-lg. Groups nest: md:(p-8 hover:(p-10)).
4. There is no tailwind.config.js, no @tailwind, no @import "tailwindcss",
   no @theme and no @apply. Settings go in kbach.config.js
   (export default { darkMode, theme, extend, compose }). Custom animations
   go in extend.keyframes and extend.animation and are used as
   animate-<name>. To reuse a set of classes, name it in compose:
   { btn: 'px-4 py-2 rounded-lg hover:(bg-blue-7)' } and write className="btn"
   (md:btn works too; the element's own classes win over btn's).
5. Plain HTML page: put <script>window.kbachConfig = { ... }</script> BEFORE
   <script src="https://cdn.jsdelivr.net/npm/kbach-browser@beta"></script>.
   A theme button calls Kbach.toggle() and needs darkMode: 'class' or
   'attribute' in that config.
6. React with Vite: import { kbach } from 'kbach-react/vite' and add kbach()
   to plugins; import './kbach.css' once in the entry file. Write every class
   in full: never build one from pieces like 'bg-' + color.
7. React Native: 'kbach-react-native/babel-plugin' must be in
   babel.config.js. On a phone there is no grid, no gradients, no filters, no
   transitions or animations, no group-*, peer-*, before: or after:. Use
   flex-row for rows (a View is a column). Values in brackets: px or rem only.
8. Kbach also has classes Tailwind does not (web only). Use them instead of
   writing keyframes, media queries or JavaScript for the same thing:
   - animate-fade-in-up, animate-zoom-in, animate-shake, animate-shimmer, with
     animate-delay-200, animate-duration-700, animate-once; stagger-100 on a
     list's parent; animate-on-view to play it on scroll. Put motion-safe:
     before animations that move.
   - pt-safe, pb-safe-or-4, h-screen-safe for a phone's notch and home bar.
   - p-fluid-8, gap-fluid-4/12, text-fluid-4xl grow with the screen.
   - grid-cols-fit-64: as many columns as fit, no breakpoints needed.
   - prose on the box around Markdown or CMS text, whose headings and lists have
     no classes. Not prose-invert: dark:text-white on the box is enough.
   - anchor/menu on a button and anchored/menu anchor-bottom on its popup.
   - corner-squircle, clip-hexagon, text-gradient, text-stroke-2, ease-spring.
9. Dark mode switches use useTheme() from 'kbach-react' or
   'kbach-react-native': { mode, isDark, setMode, toggle }.

Full documentation: https://kbach.vercel.app`;

const START = '<!-- kbach:ai-rules:start -->';
const END = '<!-- kbach:ai-rules:end -->';

/** The section written into an instructions file, between markers so it can be found and updated later. */
export function aiRulesSection(): string {
  return `${START}\n## Kbach (styling)\n\nThis project is styled with Kbach.\n\n${AI_RULES}\n${END}\n`;
}

/**
 * The files AI tools read. AGENTS.md, which most tools share, is created when missing; the others
 * are only updated when the project has them.
 */
export const AI_FILES: { path: string; create: boolean }[] = [
  { path: 'AGENTS.md', create: true },
  { path: 'CLAUDE.md', create: false },
  { path: 'GEMINI.md', create: false },
  { path: '.github/copilot-instructions.md', create: false },
];

export type AiFileResult = 'created' | 'added' | 'updated' | 'up-to-date' | 'skipped-missing';

/**
 * Puts the rules section into one file: creates it, appends the section, replaces an older one, or
 * does nothing when it's current. Text outside the markers is left as it is.
 */
export function upsertAiRules(file: string, create: boolean, dryRun: boolean): AiFileResult {
  const section = aiRulesSection();
  if (!existsSync(file)) {
    if (!create) return 'skipped-missing';
    if (!dryRun) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileAtomic(file, `# Instructions for AI assistants\n\n${section}`);
    }
    return 'created';
  }
  const text = readFileSync(file, 'utf-8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const start = text.indexOf(START);
  const end = text.indexOf(END);
  if (start !== -1 && end > start) {
    const current = text.slice(start, end + END.length).replace(/\r\n/g, '\n');
    if (current === section.trimEnd()) return 'up-to-date';
    const next = text.slice(0, start) + section.trimEnd().replace(/\n/g, eol) + text.slice(end + END.length);
    if (!dryRun) writeFileAtomic(file, next);
    return 'updated';
  }
  const sep = text.length === 0 || text.endsWith(eol + eol) ? '' : text.endsWith(eol) ? eol : eol + eol;
  if (!dryRun) writeFileAtomic(file, text + sep + section.replace(/\n/g, eol));
  return 'added';
}

/** Writes the rules into every AI instructions file of the project at `root`. */
export function writeAiRules(root: string, dryRun: boolean): { path: string; result: AiFileResult }[] {
  return AI_FILES.map(({ path, create }) => ({ path, result: upsertAiRules(join(root, path), create, dryRun) }));
}
