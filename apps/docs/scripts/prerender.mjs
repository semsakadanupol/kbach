// After `vite build`: writes dist/<page>/index.html for every page in
// content/, each with its own <title> and description, so any static host
// serves /installation and the rest directly (no rewrite rules needed),
// and a 404.html for everything else. The app takes over in the browser.
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const shell = readFileSync(join(dist, 'index.html'), 'utf-8');

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The site's address, for the tags that need a full URL (canonical, the
// language alternates, og:url) and for sitemap.xml. Set it when deploying:
//   KBACH_DOCS_URL=https://docs.example.com npm run build
// Without it the pages still get their share tags (title, description,
// picture), but no canonical, alternates or sitemap.
const SITE = (process.env.KBACH_DOCS_URL ?? '').replace(/\/+$/, '');
const abs = (path) => SITE + path;

/** A page's HTML: the built shell with its own title, description, language and share tags. */
function page(title, description, lang = 'en', path = null) {
  const en = path && (path.replace(/^\/km(?=\/|$)/, '') || '/');
  const km = en !== null && (en === '/' ? '/km' : '/km' + en);
  const tags = [
    ['og:type', 'website'],
    ['og:site_name', lang === 'km' ? 'ឯកសារ Kbach' : 'Kbach Docs'],
    ['og:title', title],
    ['og:description', description],
    ['og:locale', lang === 'km' ? 'km_KH' : 'en_US'],
    ['og:image', abs('/og.png')],
    ['og:image:width', '1200'],
    ['og:image:height', '630'],
    ['og:image:alt', 'Kbach: one set of classes, every platform.'],
  ]
    .map(([k, v]) => '<meta property="' + k + '" content="' + escape(v) + '" />')
    .concat(
      [
        ['twitter:card', 'summary_large_image'],
        ['twitter:title', title],
        ['twitter:description', description],
        ['twitter:image', abs('/og.png')],
      ].map(([k, v]) => '<meta name="' + k + '" content="' + escape(v) + '" />'),
    );
  if (SITE && path) {
    tags.push(
      '<meta property="og:url" content="' + escape(abs(path)) + '" />',
      '<link rel="canonical" href="' + escape(abs(path)) + '" />',
      '<link rel="alternate" hreflang="en" href="' + escape(abs(en)) + '" />',
      '<link rel="alternate" hreflang="km" href="' + escape(abs(km)) + '" />',
      '<link rel="alternate" hreflang="x-default" href="' + escape(abs(en)) + '" />',
    );
  }
  return shell
    .replace(/<html lang="[^"]*"/, '<html lang="' + lang + '"')
    .replace(/<title>[^<]*<\/title>/, '<title>' + escape(title) + '</title>')
    .replace(/<meta name="description" content="[^"]*"/, '<meta name="description" content="' + escape(description) + '"')
    .replace('</head>', `    ${tags.join('\n    ')}\n  </head>`);
}

const metaOf = (src) =>
  Object.fromEntries(
    [...(src.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '').matchAll(/^(\w+):\s*(.*)$/gm)].map((m) => [m[1], m[2].trim()]),
  );

let count = 0;
const paths = ['/'];
for (const file of readdirSync(join(root, 'content')).filter((f) => f.endsWith('.md'))) {
  const slug = file.replace(/\.md$/, '');
  const src = readFileSync(join(root, 'content', file), 'utf-8').replace(/\r\n/g, '\n');
  const meta = Object.fromEntries(
    [...(src.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '').matchAll(/^(\w+):\s*(.*)$/gm)].map((m) => [m[1], m[2].trim()]),
  );
  mkdirSync(join(dist, slug), { recursive: true });
  writeFileSync(join(dist, slug, 'index.html'), page((meta.title ?? slug) + ' · Kbach Docs', meta.description ?? '', 'en', '/' + slug));
  paths.push('/' + slug);
  count++;
}
// the home page (components/Landing.tsx)
writeFileSync(
  join(dist, 'index.html'),
  page('Kbach: one set of classes for web, native and HTML', 'Style React, React Native and plain HTML with short class names, from one Rust engine.', 'en', '/'),
);
writeFileSync(join(dist, '404.html'), page('Not found · Kbach Docs', 'This page does not exist.').replace('</head>', '  <meta name="robots" content="noindex" />\n  </head>'));

// Khmer: /km/<page> for every page, its Khmer title where content/km/ has it (else the English one)
let khmer = 0;
for (const file of readdirSync(join(root, 'content')).filter((f) => f.endsWith('.md'))) {
  const slug = file.replace(/\.md$/, '');
  const kmFile = join(root, 'content', 'km', file);
  let meta;
  try {
    meta = metaOf(readFileSync(kmFile, 'utf-8'));
    khmer++;
  } catch {
    meta = metaOf(readFileSync(join(root, 'content', file), 'utf-8'));
  }
  mkdirSync(join(dist, 'km', slug), { recursive: true });
  writeFileSync(join(dist, 'km', slug, 'index.html'), page((meta.title ?? slug) + ' · ឯកសារ Kbach', meta.description ?? '', 'km', '/km/' + slug));
}
mkdirSync(join(dist, 'km'), { recursive: true });
writeFileSync(
  join(dist, 'km', 'index.html'),
  page('Kbach៖ class តែមួយសម្រាប់ web, native និង HTML', 'រចនា React, React Native និង HTML ធម្មតា ដោយឈ្មោះ class ខ្លីៗ ពី Rust engine តែមួយ។', 'km', '/km'),
);
// robots.txt, and with the site's address a sitemap of every page in both
// languages (each entry naming its other-language version)
if (SITE) {
  const kmOf = (p) => (p === '/' ? '/km' : '/km' + p);
  const url = (loc, p) => `  <url>
    <loc>${escape(abs(loc))}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="${escape(abs(p))}"/>
    <xhtml:link rel="alternate" hreflang="km" href="${escape(abs(kmOf(p)))}"/>
  </url>`;
  const urls = paths.flatMap((p) => [url(p, p), url(kmOf(p), p)]);
  writeFileSync(
    join(dist, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`,
  );
}
writeFileSync(join(dist, 'robots.txt'), `User-agent: *\nAllow: /\n${SITE ? `\nSitemap: ${abs('/sitemap.xml')}\n` : ''}`);
// llms.txt and llms-full.txt, for AI assistants (https://llmstxt.org): the
// rules from the "Using AI assistants" page (its first ```text block, so
// the page and the file can't disagree), then every page in sidebar order;
// and the whole English documentation as one text file.
{
  const read = (slug) => readFileSync(join(root, 'content', slug + '.md'), 'utf-8').replace(/\r\n/g, '\n');
  const nav = [...readFileSync(join(root, 'src', 'docs.ts'), 'utf-8').matchAll(/\{ title: '([^']+)', pages: \[([^\]]*)\]/g)].map((m) => ({
    title: m[1],
    pages: [...m[2].matchAll(/'([^']+)'/g)].map((p) => p[1]),
  }));
  const rules = read('ai-assistants').match(/^```text\n([\s\S]*?)^```/m)[1].trim();
  const url = (slug) => (SITE ? SITE : '') + '/' + slug;
  const lines = [
    '# Kbach',
    '',
    '> Kbach styles React (web), React Native and plain HTML pages with short utility class names, from one Rust engine. Class names follow Tailwind CSS v4.3, except the colors: shades run 1 to 12, not 50 to 950.',
    '',
    '## Rules',
    '',
    rules,
    '',
  ];
  for (const section of nav) {
    lines.push('## ' + section.title, '');
    for (const slug of section.pages) {
      const meta = metaOf(read(slug));
      lines.push('- [' + (meta.title ?? slug) + '](' + url(slug) + '): ' + (meta.description ?? ''));
    }
    lines.push('');
  }
  lines.push('## Optional', '', '- [The whole documentation in one file](' + url('llms-full.txt') + ')', '');
  writeFileSync(join(dist, 'llms.txt'), lines.join('\n'));

  const full = ['# Kbach documentation', '', '## Rules', '', rules, ''];
  for (const section of nav) {
    for (const slug of section.pages) {
      const src = read(slug);
      const meta = metaOf(src);
      const body = src
        .replace(/^---\n[\s\S]*?\n---\n/, '')
        .replace(/^::(cards|palette|extension|playground)\s*$/gm, '')
        // the Installation page's tabs: each tab becomes a plain section title
        .replace(/^:::tab (.+?) \{#[\w-]+\}.*$/gm, '## For $1')
        .replace(/^:::(tabs)?\s*$/gm, '')
        .replace(/\s\{#[\w-]+\}$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
      full.push('---', '', '# ' + (meta.title ?? slug), '', 'Source: ' + url(slug), '', meta.description ?? '', '', body, '');
    }
  }
  writeFileSync(join(dist, 'llms-full.txt'), full.join('\n'));
}
if (!SITE) console.log('prerender: KBACH_DOCS_URL is not set, so no canonical links, language alternates or sitemap.xml');
console.log('prerender: wrote ' + count + ' page shells, index.html and 404.html; ' + count + ' Khmer shells (' + khmer + ' translated)');
