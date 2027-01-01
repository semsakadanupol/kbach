/**
 * Kbach's CSS for any build that runs PostCSS: Next.js (webpack and Turbopack), CRA, and others.
 * The same output as the Vite plugin, from the same core (staticCss/engine.ts).
 *
 * It scans everything again on each run, with no state kept between runs: bundlers give a PostCSS
 * plugin no long-lived watcher the way Vite does, so state might not survive between rebuilds.
 */
import postcss from 'postcss';
import type { Plugin as PostcssPlugin, Result, Root, ChildNode, Comment } from 'postcss';
import { existsSync } from 'fs';
import { resolve as resolvePath } from 'path';
import { createKbachStaticCssEngine } from '../staticCss/engine';
import { resolveEffectiveTheme, DEFAULT_SCAN_DIRS } from '../vite-plugin/index';
import type { ThemeConfig } from '../theme';
import type { KbachConfig } from '../config';
import { bold, gray, highlight, kbachTag } from '../terminalWarn';

export interface KbachPostcssPluginOptions {
  /**
   * The folder to scan from. Defaults to `process.cwd()`; set it when the project's sources aren't
   * under where PostCSS runs.
   */
  root?: string;
  /** Same as `KbachPluginOptions.theme` (vite-plugin/index.ts). */
  theme?: ThemeConfig;
  /** Same as `KbachPluginOptions.config`. */
  config?: KbachConfig;
  /** Directories to scan for class strings, relative to `root`. Defaults to the same set the Vite plugin uses. */
  include?: string[];
  /** Same as `KbachPluginOptions.safelist`. */
  safelist?: string[];
}

const KBACH_START_TEXT = 'kbach:start';
const KBACH_END_TEXT = 'kbach:end';

function isKbachMarker(node: ChildNode | undefined, text: string): node is Comment {
  return !!node && node.type === 'comment' && node.text === text;
}

/** The markers' positions among the file's top-level nodes (-1: not there). */
interface Markers {
  start: number;
  end: number;
}

function findMarkers(root: Root): Markers {
  const start = root.nodes.findIndex((node) => isKbachMarker(node, KBACH_START_TEXT));
  if (start === -1) return { start, end: -1 };
  const end = root.nodes.findIndex((node, i) => i > start && isKbachMarker(node, KBACH_END_TEXT));
  return { start, end };
}

/**
 * Replaces what's between `/* kbach:start *\/` and `/* kbach:end *\/` with `generatedCss`, the same
 * markers the Vite plugin uses.
 */
function spliceGeneratedCss(root: Root, { start, end }: Markers, generatedCss: string): void {
  const nodes = root.nodes;
  for (const stale of nodes.slice(start + 1, end)) stale.remove();

  const parsed = postcss.parse(generatedCss);
  let after: ChildNode = nodes[start]!;
  // (a copy of the list: moving a node out of `parsed` changes `parsed.nodes`)
  for (const node of [...parsed.nodes]) {
    root.insertAfter(after, node);
    after = node;
  }
}

function warnHalfMarkers(file: string | undefined): void {
  const where = gray(`marker pair is in ${file ?? 'this file'} — nothing was generated.`);
  const fix = gray("put both markers in the file, kbach:start first (the same convention as the Vite plugin's kbach.css).");
  const markers = `${highlight('/* kbach:start */')}${gray(' / ')}${highlight('/* kbach:end */')}`;
  // eslint-disable-next-line no-console
  console.warn(`${kbachTag()} ${gray('Only half of the')} ${markers} ${where}\n  ${bold('fix:')} ${fix}`);
}

/** Tells the bundler which files this CSS depends on, so that saving one rebuilds it. */
function watchSources(result: Result, projectRoot: string, includeDirs: string[]): void {
  // every file in the scanned folders (`dir-dependency`: webpack and Turbopack follow it, as for
  // Tailwind)
  for (const dir of includeDirs) {
    result.messages.push({ type: 'dir-dependency', plugin: 'kbach', dir: resolvePath(projectRoot, dir), glob: '**/*' });
  }
  // the config, which loadConfigFile reads fresh on each run, past Node's cache
  for (const name of ['kbach.config.js', 'kbach.config.mjs', 'kbach.config.cjs']) {
    const file = resolvePath(projectRoot, name);
    if (existsSync(file)) result.messages.push({ type: 'dependency', plugin: 'kbach', file });
  }
}

/**
 * `postcss.config.js`:
 * ```js
 * module.exports = { plugins: { 'kbach-react/postcss': {} } };
 * ```
 * Fills the CSS file that has the `kbach:start`/`kbach:end` markers (usually `app/globals.css`).
 * Other CSS files pass through untouched, without a scan.
 */
export default function kbachPostcss(options: KbachPostcssPluginOptions = {}): PostcssPlugin {
  return {
    postcssPlugin: 'kbach',
    async Once(root, { result }) {
      // Only the file with the markers gets Kbach's CSS; every other stylesheet is left alone
      // before any scan. Half a marker pair is a mistake, and says so.
      const markers = findMarkers(root);
      const hasStart = markers.start !== -1;
      const hasEnd = root.nodes.some((n) => isKbachMarker(n, KBACH_END_TEXT));
      if (!hasStart && !hasEnd) return;
      if (markers.end === -1) {
        warnHalfMarkers(result.opts.from);
        return;
      }

      const projectRoot = options.root ?? process.cwd();
      const includeDirs = options.include ?? DEFAULT_SCAN_DIRS;
      const engine = createKbachStaticCssEngine({
        root: projectRoot,
        theme: await resolveEffectiveTheme(projectRoot, options),
        includeDirs,
        safelist: options.safelist ?? [],
      });
      engine.scanProjectCssSelectorsOnce();
      engine.initialScan();
      engine.processSafelist();

      watchSources(result, projectRoot, includeDirs);
      spliceGeneratedCss(root, markers, engine.generateCSS());
    },
  };
}

kbachPostcss.postcss = true;
