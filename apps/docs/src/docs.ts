import { parsePage, type Page } from './markdown/parse';
import { currentLocale, localHref, type Locale } from './i18n';

// Every page is a Markdown file in content/, and in Khmer content/km/ (the
// same file name). The sidebar order is set here.
const files = import.meta.glob('../content/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const khmerFiles = import.meta.glob('../content/km/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export interface DocPage extends Page {
  slug: string;
  title: string;
  description: string;
  /** its section's English title (docs.ts NAV), the key for its name in either language */
  section: string;
  locale: Locale;
  /** asked for in Khmer, but there's no Khmer page yet: this is the English one */
  fallback?: boolean;
}

export const NAV: { title: string; pages: string[] }[] = [
  { title: 'Getting started', pages: ['introduction', 'installation', 'quick-start', 'editor-setup'] },
  { title: 'Core concepts', pages: ['how-it-works', 'utility-classes', 'variants', 'colors', 'dark-mode', 'dynamic-classes'] },
  { title: 'Platforms', pages: ['web', 'react-native', 'plain-html'] },
  {
    title: 'Utilities',
    pages: [
      'layout', 'flexbox-grid', 'spacing', 'sizing', 'typography', 'backgrounds', 'borders', 'effects',
      'filters', 'tables', 'transitions-animation', 'transforms', 'interactivity', 'svg', 'accessibility',
    ],
  },
  { title: 'Customization', pages: ['configuration', 'theme-colors', 'spacing-screens-fonts'] },
  { title: 'API reference', pages: ['react-api', 'plugin-options', 'react-native-api', 'browser-api', 'cli'] },
  { title: 'Help', pages: ['common-mistakes', 'ai-assistants', 'coming-from-tailwind', 'troubleshooting', 'faq'] },
];
// content/playground.md is its own page (/playground), outside the docs: no sidebar, not in this list.

/** Pages that moved: the old URL keeps working and lands on the new place. */
export const REDIRECTS: Record<string, { slug: string; href: string }> = {
  cdn: { slug: 'plain-html', href: '/plain-html' },
  'tailwind-differences': { slug: 'coming-from-tailwind', href: '/coming-from-tailwind' },
};

function load(sources: Record<string, string>, locale: Locale): Map<string, DocPage> {
  const pages = new Map<string, DocPage>();
  for (const [path, src] of Object.entries(sources)) {
    const slug = path.split('/').pop()!.replace(/\.md$/, '');
    const page = parsePage(src);
    const section = NAV.find((s) => s.pages.includes(slug))?.title ?? '';
    pages.set(slug, { ...page, slug, section, locale, title: page.meta.title ?? slug, description: page.meta.description ?? '' });
  }
  return pages;
}
const bySlug = load(files, 'en');
const khmerBySlug = load(khmerFiles, 'km');

export const HOME = 'introduction';

/** A page in a language (the page's by default): its Khmer text, else the English one marked as a fallback. */
export function getPage(slug: string, locale: Locale = currentLocale()): DocPage | undefined {
  const s = slug || HOME;
  if (locale === 'km') {
    const km = khmerBySlug.get(s);
    if (km) return km;
    const en = bySlug.get(s);
    return en && { ...en, fallback: true };
  }
  return bySlug.get(s);
}

/** Pages in sidebar order, in a language (English where a page isn't translated yet). */
export function pagesIn(locale: Locale = currentLocale()): DocPage[] {
  return NAV.flatMap((s) => s.pages)
    .map((slug) => getPage(slug, locale))
    .filter((p): p is DocPage => !!p);
}

/** Pages in sidebar order, in English. */
export const PAGES: DocPage[] = pagesIn('en');

/** Which pages have Khmer text. */
export function hasKhmer(slug: string): boolean {
  return khmerBySlug.has(slug);
}

/** Every page has its own path (/km/… in Khmer); / is the home page (components/Landing.tsx). */
export function hrefFor(slug: string, locale: Locale = currentLocale()): string {
  return localHref('/' + slug, locale);
}

export function neighbors(slug: string, locale: Locale = currentLocale()): { prev?: DocPage; next?: DocPage } {
  const pages = pagesIn(locale);
  const i = pages.findIndex((p) => p.slug === slug);
  return { prev: pages[i - 1], next: i >= 0 ? pages[i + 1] : undefined };
}

// Version shown in the header, read from the @kbach/react package in this repo.
export { version as KBACH_VERSION } from '../../../packages/react/package.json';
