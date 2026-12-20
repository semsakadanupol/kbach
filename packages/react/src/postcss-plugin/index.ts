/**
 * Kbach's CSS for any build that runs PostCSS: Next.js (webpack and Turbopack), CRA, and others.
 * The same output as the Vite plugin, from the same core (staticCss/engine.ts).
 *
 * It scans everything again on each run, with no state kept between runs: bundlers give a PostCSS
 * plugin no long-lived watcher the way Vite does, so state might not survive between rebuilds.
 */
import postcss from 'postcss';
import type { Plugin as PostcssPlugin, Root, ChildNode, Comment } from 'postcss';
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
  /** Same as `KbachPluginOptions.theme` (vite-plugin/index.ts) — see its own doc comment. */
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

/** Where the `kbach:start` / `kbach:end` markers sit among `root`'s top-level nodes (-1: not there). */
function findMarkers(root: Root): { start: number; end: number } {
  const nodes = root.nodes;
  let start = -1;
  let end = -1;
  for (let i = 0; i < nodes.length; i++) {
    if (start === -1 && isKbachMarker(nodes[i], KBACH_START_TEXT)) {
      start = i;
      continue;
    }
    if (start !== -1 && isKbachMarker(nodes[i], KBACH_END_TEXT)) {
      end = i;
      break;
    }
  }
  return { start, end };
}

/**
 * Replaces what's between `/* kbach:start *\/` and `/* kbach:end *\/` with `generatedCss`, the same
 * markers the Vite plugin uses.
 */
function spliceGeneratedCss(root: Root, { start, end }: { start: number; end: number }, generatedCss: string): void {
  const nodes = root.nodes;
  for (const stale of nodes.slice(start + 1, end)) stale.remove();

  const parsed = postcss.parse(generatedCss);
  const newNodes: ChildNode[] = [...parsed.nodes]; // snapshot — reparenting below mutates parsed.nodes in place
  let after: ChildNode = nodes[start]!;
  for (const node of newNodes) {
    root.insertAfter(after, node);
    after = node;
  }
}

/**
 * `postcss.config.js`:
 * ```js
 * module.exports = { plugins: { '@kbach/react/postcss': {} } };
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
        // eslint-disable-next-line no-console
        console.warn(
          `${kbachTag()} ${gray('Only half of the')} ${highlight('/* kbach:start */')}${gray(' / ')}${highlight('/* kbach:end */')} ${gray('marker pair is in ' + (result.opts.from ?? 'this file') + ' — nothing was generated.')}\n  ${bold('fix:')} ${gray("put both markers in the file, kbach:start first (the same convention as the Vite plugin's kbach.css).")}`,
        );
        return;
      }
      const projectRoot = options.root ?? process.cwd();
      const theme = await resolveEffectiveTheme(projectRoot, options);
      const includeDirs = options.include ?? DEFAULT_SCAN_DIRS;
      const safelist = options.safelist ?? [];

      const engine = createKbachStaticCssEngine({
        root: projectRoot,
        theme,
        includeDirs,
        safelist,
      });
      engine.scanProjectCssSelectorsOnce();
      engine.initialScan();
      engine.processSafelist();

      // Tells the bundler this CSS depends on every file in the scanned folders, so editing a .tsx
      // rebuilds it (`dir-dependency`, which webpack and Turbopack honor, as for Tailwind).
      for (const dir of includeDirs) {
        result.messages.push({
          type: 'dir-dependency',
          plugin: 'kbach',
          dir: resolvePath(projectRoot, dir),
          glob: '**/*',
        });
      }
      // And on kbach.config.*, so saving it rebuilds the CSS with the new
      // theme (loadConfigFile reads it fresh each run, past Node's cache).
      for (const name of ['kbach.config.js', 'kbach.config.mjs', 'kbach.config.cjs']) {
        const file = resolvePath(projectRoot, name);
        if (existsSync(file)) result.messages.push({ type: 'dependency', plugin: 'kbach', file });
      }

      spliceGeneratedCss(root, markers, engine.generateCSS());
    },
  };
}

kbachPostcss.postcss = true;
