import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { kbach } from '@kbach/react/vite';

// kbach() finds kbach.config.js at this folder's root on its own.
// Page text lives in content/*.md, outside the scanned folders, so class
// names written in code samples never end up in the stylesheet.
//
// Live previews are the exception: their classes are safelisted, so their
// CSS is in kbach.css from the first paint. Without it a preview has no size
// until the engine loads and styles it, and the page grows under the reader
// (a link to a section further down lands in the wrong place). Only the
// classes of "preview" fences are taken, never plain code samples.
function previewClasses(): string[] {
  const dir = join(__dirname, 'content');
  const out = new Set<string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.md'))) {
    const md = readFileSync(join(dir, file), 'utf8').replace(/\r\n/g, '\n');
    for (const block of md.matchAll(/^```preview[^\n]*\n([\s\S]*?)^```/gm)) {
      for (const attr of block[1].matchAll(/\sclass="([^"]*)"/g)) {
        for (const cls of attr[1].split(/\s+/)) if (cls) out.add(cls);
      }
    }
  }
  return [...out].sort();
}

// When each page last changed, for the "Last updated" line under it: the
// date of the last commit that touched its file (one git call for all of
// them), else, for a file not committed yet, when it was last saved.
// Keyed like "installation" and "km/installation".
function pageDates(): Record<string, string> {
  const dir = join(__dirname, 'content');
  const dates: Record<string, string> = {};
  try {
    const log = execFileSync('git', ['log', '--format=@%cI', '--name-only', '--', '.'], { cwd: dir, encoding: 'utf8', maxBuffer: 64 << 20 });
    let date = '';
    for (const line of log.split('\n')) {
      if (line.startsWith('@')) date = line.slice(1).trim();
      else if (line.startsWith('apps/docs/content/') && line.endsWith('.md')) {
        const key = line.slice('apps/docs/content/'.length, -3);
        if (!(key in dates)) dates[key] = date;
      }
    }
  } catch {
    // not a git checkout: modified times only
  }
  for (const sub of ['', 'km/']) {
    for (const file of readdirSync(join(dir, sub)).filter((f) => f.endsWith('.md'))) {
      const key = sub + file.slice(0, -3);
      if (!(key in dates)) dates[key] = statSync(join(dir, sub, file)).mtime.toISOString();
    }
  }
  return dates;
}

export default defineConfig({
  plugins: [kbach({ safelist: previewClasses() }), react()],
  define: { __PAGE_DATES__: JSON.stringify(pageDates()) },
});
