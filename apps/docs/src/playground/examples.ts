import type { ScriptLang } from './script';
import { DEFAULT_CONFIG } from './config';

// Starter pages in content/playground/ (outside the scanned folders: their
// classes come from the engine at runtime, not from the site's own
// kbach.css). Each is an .html file, a whole document titled by its <title>
// (or a body's markup whose first line is an HTML comment with the title),
// plus an optional .js or .ts file of the same name.

const htmlFiles = import.meta.glob('../../content/playground/*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
// an example's own kbach.config.js (its theme): <id>.config.js, else the default one
const configFiles = import.meta.glob('../../content/playground/*.config.js', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const scriptFiles = import.meta.glob('../../content/playground/*.{js,ts}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export interface Example {
  id: string;
  name: string;
  hint: string;
  html: string;
  script: string;
  lang: ScriptLang;
  /** its kbach.config.js */
  config: string;
}

const lf = (s: string) => s.replace(/\r\n/g, '\n');

// The playground offers one example, the landing page. The other files in
// content/playground/ are kept on disk but not loaded.
const ONLY_EXAMPLE = '1-landing';

export const EXAMPLES: Example[] = Object.entries(htmlFiles)
  .filter(([path]) => path.endsWith('/' + ONLY_EXAMPLE + '.html'))
  .map(([path, source]) => {
    const base = path.replace(/\.html$/, '');
    const id = base.split('/').pop()!;
    const m = /^<!--\s*(.*?)\s*-->\s*\r?\n?/.exec(source);
    // the title: a first-line comment (a body's markup), else a whole document's <title>
    const title = m ? m[1] : (/<title>\s*(.*?)\s*<\/title>/i.exec(source)?.[1] ?? id);
    // "Navbar: links from md up" / "Pricing (try the widths)" → a name and a hint
    const parts = /^(.*?)(?::\s*(.*)|\s*\((.*)\))?$/.exec(title)!;
    const hint = parts[2] ?? parts[3] ?? '';
    const ts = scriptFiles[base + '.ts'];
    return {
      id,
      name: parts[1],
      hint: hint ? hint[0].toUpperCase() + hint.slice(1) : '',
      html: lf(m ? source.slice(m[0].length) : source),
      script: lf(ts ?? scriptFiles[base + '.js'] ?? ''),
      lang: ts !== undefined ? 'ts' : 'js',
      config: lf(configFiles[base + '.config.js'] ?? DEFAULT_CONFIG),
    };
  });
