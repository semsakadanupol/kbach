// Where the docs live, in one place: the repository (for "Edit this page"
// and "Report an issue") and each page's source file in it.
import type { DocPage } from './docs';

export const GITHUB = 'https://github.com/semsakadanupol/kbach';
export const LICENSE_URL = GITHUB + '/blob/main/LICENSE';
export const ISSUES_URL = GITHUB + '/issues';

/** The page's Markdown file, as a path in the repository. */
export function sourcePath(page: Pick<DocPage, 'slug' | 'locale' | 'fallback'>): string {
  return 'apps/docs/content/' + (page.locale === 'km' && !page.fallback ? 'km/' : '') + page.slug + '.md';
}

/** GitHub's editor for the page's Markdown file. */
export function editUrl(page: Pick<DocPage, 'slug' | 'locale' | 'fallback'>): string {
  return GITHUB + '/edit/main/' + sourcePath(page);
}

/** A new issue about the page, its title and address filled in. */
export function issueUrl(page: Pick<DocPage, 'slug' | 'locale' | 'fallback' | 'title'>): string {
  const title = 'Docs: ' + page.title;
  const body = 'Page: ' + (typeof location === 'undefined' ? '/' + page.slug : location.origin + location.pathname) + '\n\n';
  return ISSUES_URL + '/new?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
}

// When each page last changed: its file's last commit, else (a file not
// committed yet) its modified time. Worked out at build time (vite.config.ts).
declare const __PAGE_DATES__: Record<string, string>;
const DATES: Record<string, string> = typeof __PAGE_DATES__ === 'undefined' ? {} : __PAGE_DATES__;

/** When the page's file last changed (an ISO date), if known. */
export function lastUpdated(page: Pick<DocPage, 'slug' | 'locale' | 'fallback'>): string | undefined {
  return DATES[sourcePath(page).replace('apps/docs/content/', '').replace(/\.md$/, '')];
}
