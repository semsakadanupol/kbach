import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { clsx, useTheme } from '@kbach/react';
import { KBACH_VERSION, NAV, REDIRECTS, getPage, hrefFor, HOME, type DocPage } from './docs';
import { GITHUB, ISSUES_URL, LICENSE_URL, editUrl, issueUrl, lastUpdated } from './site';
import { RenderBlocks } from './markdown/render';
import { navigate, onLinkClick, scrollToHashTarget, slugFromPath, usePath } from './router';
import { localHref, localeOf, stripLocale, useLocale, useT } from './i18n';
import { LanguageSwitch } from './components/LanguageSwitch';
import { Sidebar } from './components/Sidebar';
import { Toc } from './components/Toc';
import { Pager } from './components/Pager';
import { Logo } from './components/Logo';
import { HeroBackdrop, Landing } from './components/Landing';
import { SECTION_INFO } from './components/sections';
import { Playground } from './components/registry';
import { ThemeSwitch } from './components/ThemeSwitch';
import { SearchButton, SearchDialog } from './components/Search';
import { ArrowRightIcon, BoltIcon, BugIcon, ChevronRightIcon, CloseIcon, CodeIcon, GitHubIcon, LayersIcon, MenuIcon, PaletteIcon, PencilIcon, PlayIcon, SearchIcon } from './components/icons';


type Place = 'home' | 'docs' | 'playground';

/** Where each part of the site starts. */
const PLACES: { id: Exclude<Place, 'home'>; label: string; href: string }[] = [
  { id: 'docs', label: 'Docs', href: '/introduction' },
  { id: 'playground', label: 'Playground', href: '/playground' },
];

/** The home page's links: the main parts of the docs, then the playground. */
const HOME_LINKS = [
  { label: 'Docs', href: '/introduction', icon: BoltIcon, note: 'Start here: what Kbach is, and how to install it' },
  { label: 'Utilities', href: '/layout', icon: LayersIcon, note: 'Every class, with its CSS and a live preview' },
  { label: 'Customization', href: '/configuration', icon: PaletteIcon, note: 'Your colors, spacing and fonts in kbach.config.js', wide: true },
  { label: 'API', href: '/react-api', icon: CodeIcon, note: 'React, React Native, the plugins, the CDN script, the CLI', wide: true },
  { label: 'Playground', href: '/playground', icon: PlayIcon, note: 'Try classes in your browser, nothing to install' },
];

/** The logo always goes home. Inside the docs it also says which part you're in. */
function Brand({ at }: { at: Place }) {
  const t = useT();
  const part = PLACES.find((p) => p.id === at);
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <a href={localHref('/')} onClick={onLinkClick} aria-label={t('Kbach home')} className="flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold">
        <Logo source={64} shown={32} className="size-8 rounded-lg shadow-sm ring-1 ring-gold/30" />
        <span className="font-display text-[1.35rem] leading-none font-semibold tracking-tight text-ink">Kbach</span>
      </a>
      {part && (
        <>
          <span className="hidden text-[1.35rem] leading-none font-light text-line sm:block" aria-hidden="true">
            /
          </span>
          <a href={localHref(part.href)} onClick={onLinkClick} className="hidden truncate text-sm font-medium text-muted transition-colors hover:text-ink sm:block">
            {t(part.label)}
          </a>
        </>
      )}
    </div>
  );
}

const iconButton = 'grid size-9 shrink-0 place-items-center rounded-lg text-lg text-muted transition-colors hover:bg-raised hover:text-ink';

function GitHubLink() {
  const t = useT();
  return (
    <a href={GITHUB} target="_blank" rel="noreferrer" aria-label={t('Kbach on GitHub')} title="GitHub" className={iconButton}>
      <GitHubIcon />
    </a>
  );
}

/**
 * Two headers in one, by place:
 *  - home: the brand, the docs' main parts in the middle, and on the right
 *    search, GitHub, the theme and a Get started button.
 *  - docs and playground: the brand with the part you're in, the version,
 *    a wide search in the middle (the docs are what you search), and a
 *    Docs | Playground switch that shows where you are.
 * On a phone both have the menu button (the menu differs by place too).
 *
 * On every page the bar is see-through until the page scrolls: no
 * background, border or blur. On the home page the hero's light runs up
 * behind it.
 */
function Header({ onMenu, onSearch, at }: { onMenu: () => void; onSearch: () => void; at: Place }) {
  const t = useT();
  const home = at === 'home';
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const clear = !scrolled;
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <header
      className={clsx(
        'sticky top-0 z-30 border-b transition-[background-color,border-color,backdrop-filter] duration-300',
        clear ? 'border-transparent bg-transparent' : 'border-line bg-page/85 backdrop-blur-md',
      )}
    >
      <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <button type="button" onClick={onMenu} aria-label={t('Open navigation')} className={clsx(iconButton, '-ml-1.5 text-xl lg:hidden')}>
          <MenuIcon />
        </button>
        <Brand at={at} />

        {home ? (
          <>
            <nav aria-label={t('Main')} className="mx-auto hidden items-center gap-1 lg:flex">
              {HOME_LINKS.map((l) => (
                // (the wide-screen-only ones make room below 1280px)
                <a key={l.href} href={localHref(l.href)} onClick={onLinkClick} className={clsx('rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-muted transition-colors hover:text-ink', l.wide && 'hidden xl:block')}>
                  {t(l.label)}
                </a>
              ))}
            </nav>
            <div className="ml-auto flex items-center gap-1 lg:ml-0">
              <button
                type="button"
                onClick={onSearch}
                aria-label={t('Search the docs')}
                title={t('Search the docs') + ' (' + (mac ? '⌘' : 'Ctrl') + ' K)'}
                className="flex h-9 items-center gap-2 rounded-lg px-2 whitespace-nowrap text-muted transition-colors hover:bg-raised hover:text-ink xl:border xl:border-line xl:pr-1.5 xl:pl-2.5"
              >
                <SearchIcon className="text-lg xl:text-base" />
                <span className="hidden text-sm xl:inline">{t('Search')}</span>
                <kbd className="hidden rounded-md border border-line bg-card px-1.5 py-0.5 font-mono text-[11px] text-muted xl:inline">{mac ? '⌘' : 'Ctrl'} K</kbd>
              </button>
              <GitHubLink />
              <LanguageSwitch className="ml-1 hidden sm:flex" />
              <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
              <div className="hidden sm:block">
                <ThemeSwitch />
              </div>
              <a
                href={localHref('/introduction')}
                onClick={onLinkClick}
                className="ml-2 hidden items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold whitespace-nowrap text-accent-ink shadow-sm transition hover:opacity-90 active:scale-[0.98] md:inline-flex"
              >
                {t('Get started')} <ArrowRightIcon className="text-sm" />
              </a>
            </div>
          </>
        ) : (
          <>
            <a
              href="https://www.npmjs.com/package/@kbach/react"
              target="_blank"
              rel="noreferrer"
              title={t('The latest release on npm')}
              className="hidden shrink-0 rounded-full border border-gold/40 bg-gold/10 px-2 py-0.5 font-mono text-[11px] font-medium text-accent transition-colors hover:bg-gold/20 md:inline-flex"
            >
              v{KBACH_VERSION}
            </a>
            <div className="hidden flex-1 justify-center px-6 md:flex">
              <SearchButton onOpen={onSearch} />
            </div>
            <div className="ml-auto flex items-center gap-1 md:ml-0">
              <button type="button" onClick={onSearch} aria-label={t('Search')} className={clsx(iconButton, 'md:hidden')}>
                <SearchIcon />
              </button>
              <nav aria-label={t('Site')} className="mr-1 hidden items-center rounded-full border border-line bg-panel p-0.5 lg:flex">
                {PLACES.map((p) => (
                  <a
                    key={p.id}
                    href={localHref(p.href)}
                    onClick={onLinkClick}
                    aria-current={at === p.id ? 'page' : undefined}
                    className={clsx(
                      'rounded-full px-3 py-1 text-[13px] font-medium transition-colors',
                      at === p.id ? 'bg-card text-ink shadow-xs ring-1 ring-line' : 'text-muted hover:text-ink',
                    )}
                  >
                    {t(p.label)}
                  </a>
                ))}
              </nav>
              <GitHubLink />
              <LanguageSwitch className="ml-1 hidden sm:flex" />
              <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
              <div className="hidden sm:block">
                <ThemeSwitch />
              </div>
            </div>
          </>
        )}
      </div>
      {/* a thin gold line, like the gilt edge of the logo (once the page scrolls) */}
      <div className={clsx('h-px bg-linear-to-r from-transparent via-gold/50 to-transparent transition-opacity duration-300', clear && 'opacity-0')} />
    </header>
  );
}

function MobileNav({ open, current, at, onClose }: { open: boolean; current: string; at: Place; onClose: () => void }) {
  const t = useT();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  return (
    <div className={clsx('fixed inset-0 z-40 lg:hidden', open ? 'visible' : 'invisible pointer-events-none')} aria-hidden={!open}>
      <div className={clsx('absolute inset-0 bg-scrim/50 backdrop-blur-sm transition-opacity duration-200', open ? 'opacity-100' : 'opacity-0')} onClick={onClose} />
      <div
        className={clsx(
          'absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col border-r border-line bg-page shadow-2xl transition-transform duration-300 ease-out',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
          <Brand at="home" />
          <button type="button" onClick={onClose} aria-label={t('Close navigation')} className="grid size-9 place-items-center rounded-lg text-xl text-muted hover:bg-raised hover:text-ink">
            <CloseIcon />
          </button>
        </div>
        {at === 'home' ? (
          <HomeMenu onClose={onClose} />
        ) : (
        <div className="flex-1 overflow-y-auto px-3 py-5">
          {/* the main places first, the current one marked */}
          <nav aria-label={t('Site')} className="mb-6 grid grid-cols-3 gap-1.5">
            {[{ id: 'home', label: 'Home', href: '/' }, ...PLACES].map((p) => {
              const on = p.id === at;
              return (
                <a
                  key={p.id}
                  href={localHref(p.href)}
                  onClick={(e) => {
                    onLinkClick(e);
                    onClose();
                  }}
                  aria-current={on ? 'page' : undefined}
                  className={clsx(
                    'rounded-lg border px-2 py-2 text-center text-[13px] font-medium transition-colors',
                    on ? 'border-gold/50 bg-gold/12 text-accent' : 'border-line text-muted hover:text-ink',
                  )}
                >
                  {t(p.label)}
                </a>
              );
            })}
          </nav>
          <Sidebar current={current} onPick={onClose} />
        </div>
        )}
        <div className="flex items-center justify-between border-t border-line px-4 py-3">
          <span className="text-sm text-muted">{t('Language')}</span>
          <LanguageSwitch />
        </div>
        <div className="flex items-center justify-between border-t border-line px-4 py-3">
          <span className="text-sm text-muted">{t('Theme')}</span>
          <ThemeSwitch />
        </div>
      </div>
    </div>
  );
}

/**
 * The phone menu on the home page: where to go, not the docs' 34 pages.
 * The same links as the wide header, each with what it's for, then Get
 * started and GitHub.
 */
function HomeMenu({ onClose }: { onClose: () => void }) {
  const t = useT();
  const go = (e: ReactMouseEvent<HTMLAnchorElement>) => {
    onLinkClick(e);
    onClose();
  };
  return (
    <div className="flex flex-1 flex-col overflow-y-auto px-3 py-5">
      <nav aria-label={t('Main')} className="space-y-1">
        {HOME_LINKS.map((l) => (
          <a key={l.href} href={localHref(l.href)} onClick={go} className="group flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition-colors hover:bg-raised">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#f5ead2] dark:bg-logo text-base text-bronze dark:text-gold shadow-sm ring-1 ring-gold/25">
              <l.icon />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-ink">{t(l.label)}</span>
              <span className="block text-xs leading-5 text-muted">{t(l.note)}</span>
            </span>
            <ChevronRightIcon className="shrink-0 text-faint transition-transform group-hover:translate-x-0.5" />
          </a>
        ))}
      </nav>
      <div className="mt-auto space-y-2 pt-6">
        <a
          href={localHref('/introduction')}
          onClick={go}
          className="flex items-center justify-center gap-2 rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-accent-ink shadow-sm transition hover:opacity-90"
        >
          {t('Get started')} <ArrowRightIcon />
        </a>
        <a
          href={GITHUB}
          target="_blank"
          rel="noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl border border-line px-4 py-3 text-sm font-semibold text-ink transition-colors hover:border-gold/60"
        >
          <GitHubIcon /> GitHub
        </a>
      </div>
    </div>
  );
}

// (section titles and pages: put in the page's language as the footer renders)
const FOOTER_LINKS: { title: string; links: { label: string; href: string }[] }[] = [
  { title: 'Documentation', links: NAV.map((s) => ({ label: s.title, href: '/' + s.pages[0] })) },
  {
    title: 'Packages',
    links: [
      { label: '@kbach/react', href: 'https://www.npmjs.com/package/@kbach/react' },
      { label: '@kbach/react-native', href: 'https://www.npmjs.com/package/@kbach/react-native' },
      { label: '@kbach/browser', href: 'https://www.npmjs.com/package/@kbach/browser' },
      { label: '@kbach/cli', href: 'https://www.npmjs.com/package/@kbach/cli' },
      { label: 'VS Code extension', href: 'https://marketplace.visualstudio.com/items?itemName=kbach.kbach-vscode' },
    ],
  },
  {
    title: 'Community',
    links: [
      { label: 'GitHub', href: GITHUB },
      { label: 'Report an issue', href: ISSUES_URL + '/new' },
      { label: 'Playground', href: '/playground' },
    ],
  },
];

function Footer() {
  const t = useT();
  return (
    <footer className="mt-24 border-t border-line pt-12 pb-12 text-[13px] leading-6 text-faint">
      <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        <div className="col-span-2 lg:col-span-1">
          <a href={localHref('/')} onClick={onLinkClick} className="inline-flex items-center gap-2.5">
            <Logo source={64} shown={32} className="size-8 rounded-lg ring-1 ring-gold/30" />
            <span className="font-display text-lg font-semibold text-ink">Kbach</span>
          </a>
          <p className="mt-3 max-w-xs text-sm leading-6 text-muted">{t('Style React, React Native and plain HTML with short class names, from one Rust engine.')}</p>
          <a href={GITHUB} target="_blank" rel="noreferrer" aria-label={t('Kbach on GitHub')} className="mt-4 -ml-1.5 grid size-8 place-items-center rounded-lg text-base text-muted transition-colors hover:bg-raised hover:text-ink">
            <GitHubIcon />
          </a>
        </div>
        {FOOTER_LINKS.map((col) => (
          <div key={col.title}>
            <p className="text-xs font-semibold tracking-[0.08em] text-ink uppercase">{t(col.title)}</p>
            <ul className="mt-3 space-y-2">
              {col.links.map((l) => {
                const external = /^https?:/.test(l.href);
                return (
                  <li key={l.href}>
                    <a
                      href={external ? l.href : localHref(l.href)}
                      onClick={external ? undefined : onLinkClick}
                      target={external ? '_blank' : undefined}
                      rel={external ? 'noreferrer' : undefined}
                      className="text-sm text-muted transition-colors hover:text-accent"
                    >
                      {t(l.label)}
                    </a>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-10 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-line pt-6">
        <p>
          {t('Copyright')} © 2026 semsakadanupol.{' '}
          <a href={LICENSE_URL} target="_blank" rel="noreferrer" className="underline decoration-line underline-offset-4 transition-colors hover:text-accent">
            {t('Released under the MIT License.')}
          </a>
        </p>
        <p className="font-mono text-xs">@kbach/react {KBACH_VERSION}</p>
      </div>
      <p className="mt-3 max-w-3xl">
        {t('Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.')}
      </p>
    </footer>
  );
}

/** Above a page title: its section, with the section's icon, then the page. */
function PageHeader({ section, nav }: { section: string; nav: string }) {
  const t = useT();
  const Icon = SECTION_INFO[section]?.icon;
  const first = NAV.find((s) => s.title === section)?.pages[0];
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 text-[13px]">
      <a
        href={first ? hrefFor(first) : '/'}
        onClick={onLinkClick}
        className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/10 py-0.5 pr-2.5 pl-1 font-medium text-accent transition-colors hover:border-gold/60"
      >
        {Icon && (
          <span className="grid size-5 place-items-center rounded-full bg-[#f5ead2] dark:bg-logo text-[11px] text-bronze dark:text-gold">
            <Icon />
          </span>
        )}
        {t(section)}
      </a>
      <ChevronRightIcon className="text-xs text-faint" />
      <span className="text-muted">{nav}</span>
    </div>
  );
}

const KHMER_MONTHS = ['មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា', 'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ'];

/** "November 8, 2026", or in Khmer "8 វិច្ឆិកា 2026" (written out here: browsers may have no Khmer month names). */
function formatDate(iso: string, locale: string): string {
  const d = new Date(iso);
  if (locale === 'km') return d.getDate() + ' ' + KHMER_MONTHS[d.getMonth()] + ' ' + d.getFullYear();
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'long' }).format(d);
}

/** Under a page: when it last changed, and where to fix it or report a mistake in it. */
function PageMeta({ page }: { page: DocPage }) {
  const t = useT();
  const locale = useLocale();
  const date = lastUpdated(page);
  const link = 'inline-flex items-center gap-1.5 rounded-md transition-colors hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold';
  return (
    <div className="mt-16 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line pt-6 text-[13px] text-muted">
      {date ? (
        <p>
          {t('Last updated')}{' '}
          <time dateTime={date} className="font-medium text-ink">
            {formatDate(date, locale)}
          </time>
        </p>
      ) : (
        <span />
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <a href={editUrl(page)} target="_blank" rel="noreferrer" className={link}>
          <PencilIcon className="text-[15px]" /> {t('Edit this page on GitHub')}
        </a>
        <a href={issueUrl(page)} target="_blank" rel="noreferrer" className={link}>
          <BugIcon className="text-[15px]" /> {t('Report an issue')}
        </a>
      </div>
    </div>
  );
}

/** The pages most people come for, offered on the 404 page. */
const POPULAR = ['installation', 'utility-classes', 'colors', 'dark-mode', 'configuration', 'troubleshooting'];

function NotFound({ onSearch }: { onSearch: () => void }) {
  const t = useT();
  return (
    <div className="py-16 text-center sm:py-20">
      <p className="font-mono text-sm text-accent">404</p>
      <h1 className="mt-2 font-display text-4xl font-semibold text-ink">{t('Page not found')}</h1>
      <p className="mt-3 text-muted">{t("That page doesn't exist, or it moved.")}</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={onSearch}
          className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-ink transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          <SearchIcon /> {t('Search the docs')}
        </button>
        <a
          href={localHref('/')}
          onClick={onLinkClick}
          className="inline-flex items-center rounded-lg border border-line bg-card px-4 py-2 text-sm font-semibold text-ink transition hover:border-gold/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          {t('Go to the home page')}
        </a>
      </div>
      <div className="mx-auto mt-14 max-w-xl text-left">
        <p className="text-xs font-semibold tracking-[0.08em] text-faint uppercase">{t('Popular pages')}</p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {POPULAR.map((slug) => getPage(slug)).filter((p): p is DocPage => !!p).map((p) => (
            <li key={p.slug}>
              <a
                href={hrefFor(p.slug)}
                onClick={onLinkClick}
                className="group flex items-center justify-between rounded-xl border border-line bg-card/60 px-4 py-3 text-sm transition hover:border-gold/60 hover:bg-card"
              >
                <span>
                  <span className="block font-medium text-ink group-hover:text-accent">{p.meta.nav ?? p.title}</span>
                  <span className="block text-xs text-faint">{t(p.section)}</span>
                </span>
                <ArrowRightIcon className="text-faint transition-transform group-hover:translate-x-0.5 group-hover:text-accent" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function App() {
  const t = useT();
  const fullPath = usePath();
  const locale = localeOf(fullPath);
  // the page, whatever its language: /km/installation is the installation page
  const path = stripLocale(fullPath);
  const home = slugFromPath(path) === '';
  // the page-change bar: counts navigations, so the first load shows none
  const [navs, setNavs] = useState(0);
  const lastPath = useRef(fullPath);
  useEffect(() => {
    if (fullPath === lastPath.current) return; // (the first load, and StrictMode's second run of it)
    lastPath.current = fullPath;
    setNavs((n) => n + 1);
  }, [fullPath]);

  // the page's language, for the browser (fonts, line breaking, screen readers)
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const rawSlug = slugFromPath(path) || HOME;
  // a moved page renders its new home right away, then the URL catches up
  const redirect = REDIRECTS[rawSlug];
  const slug = redirect ? redirect.slug : rawSlug;
  const page = getPage(slug, locale);
  const place: Place = home ? 'home' : slug === 'playground' ? 'playground' : 'docs';
  // The playground is its own page, outside the docs: no sidebar, the full width.
  const standalone = place === 'playground';
  // A page with toc: false uses the "On this page" column too.
  const wide = standalone || page?.meta.toc === 'false';
  const [menu, setMenu] = useState(false);
  const [searching, setSearching] = useState(false);

  // The browser bar's color (on a phone) blends with the page, so it follows
  // the site's theme, also after a switch (index.html sets it before the first
  // paint). The tab icon doesn't: it follows the browser's theme (index.html).
  const { isDark } = useTheme();
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#1a2125' : '#faf7f0');
  }, [isDark]);

  useEffect(() => {
    if (redirect) navigate(redirect.href + window.location.hash, { replace: true });
  }, [redirect]);

  useEffect(() => {
    document.title = home
      ? locale === 'km'
        ? 'Kbach៖ class តែមួយសម្រាប់ web, native និង HTML'
        : 'Kbach: one set of classes for web, native and HTML'
      : page
        ? page.title + ' · ' + (locale === 'km' ? 'ឯកសារ Kbach' : 'Kbach Docs')
        : t('Page not found') + ' · Kbach';
  }, [page, home, locale]);

  // Ctrl+K / Cmd+K or "/" opens search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName));
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // after a full page load at /page#section, jump to the section
  useEffect(() => {
    const target = window.location.hash ? document.getElementById(decodeURIComponent(window.location.hash.slice(1))) : null;
    if (target) scrollToHashTarget(target);
  }, []);

  // The playground is its own page: the playground alone, full screen, with
  // no navbar, footer or page text.
  if (place === 'playground') {
    return (
      <main id="content" className="bg-page font-sans text-ink antialiased">
        <h1 className="sr-only">{page?.title ?? 'Playground'}</h1>
        <Playground />
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-page font-sans text-ink antialiased">
      {navs > 0 && (
        <div
          key={navs}
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 origin-left bg-linear-to-r from-bronze via-gold to-ember shadow-[0_0_8px_rgb(199_162_93/0.6)] animate-[kbd-progress_700ms_cubic-bezier(0.22,1,0.36,1)_forwards]"
          aria-hidden="true"
        />
      )}
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-ink">
        {t('Skip to content')}
      </a>
      <Header onMenu={() => setMenu(true)} onSearch={() => setSearching(true)} at={place} />
      <MobileNav open={menu} current={home ? '' : slug} at={place} onClose={() => setMenu(false)} />
      <SearchDialog open={searching} onClose={() => setSearching(false)} />

      {home ? (
        // pulled up under the bar (its 64px and the 1px gold line), so the hero's light starts at the top
        <div className="relative isolate -mt-[65px] overflow-x-clip pt-[65px]">
          <HeroBackdrop />
          <main id="content" className="mx-auto max-w-[90rem] px-4 sm:px-6 lg:px-8">
            <Landing />
            <Footer />
          </main>
        </div>
      ) : (
      <div
        className={clsx(
          'mx-auto max-w-[90rem] px-4 sm:px-6',
          !standalone && 'lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-10',
          !wide && 'xl:grid-cols-[15.5rem_minmax(0,1fr)_13.5rem]',
        )}
      >
        {!standalone && (
          <aside className="hidden lg:block">
            <div className="sticky top-16 -ml-3 h-[calc(100dvh-4rem)] overflow-y-auto py-8 pr-2 [scrollbar-width:thin]">
              <Sidebar current={slug} />
            </div>
          </aside>
        )}

        <main id="content" className="relative isolate min-w-0 py-8 lg:py-10">
          {/* a soft gold light behind the page title, running up behind the see-through bar. Its size
              is a share of the column (not a fixed 30rem), so it fades out before the column's edges
              on a phone too, instead of being cut off there. */}
          <div className="pointer-events-none absolute inset-x-0 -top-16 -z-10 h-[22rem] bg-[radial-gradient(50%_80%_at_50%_0%,rgb(199_162_93/0.13),transparent)]" aria-hidden="true" />
          <article key={slug} lang={page?.fallback ? 'en' : undefined} className={clsx('mx-auto animate-[kbd-fade_350ms_ease-out_both]', wide ? 'max-w-none' : 'max-w-3xl')}>
            {page ? (
              <>
                {!standalone && <PageHeader section={page.section} nav={page.meta.nav ?? page.title} />}
                <h1 className="font-display text-[2.1rem] font-semibold leading-tight tracking-tight text-balance text-ink sm:text-[2.75rem]">{page.title}</h1>
                {/* asked for in Khmer, not translated yet: say so (in Khmer), then the English page */}
                {page.fallback && (
                  <p lang="km" className="mt-4 rounded-lg border border-gold/30 bg-gold/10 px-3 py-2 text-sm text-accent">
                    {t("This page isn't in Khmer yet: here it is in English.")}
                  </p>
                )}
                {page.description && <p className="mt-4 max-w-2xl text-lg leading-8 text-pretty text-muted">{page.description}</p>}
                <div className="mt-8 h-px bg-linear-to-r from-gold/50 via-line to-transparent" />
                <div className="mt-10" data-prose="">
                  <RenderBlocks blocks={page.blocks} />
                </div>
                {!standalone && <PageMeta page={page} />}
                {!standalone && <Pager slug={slug} />}
              </>
            ) : (
              <NotFound onSearch={() => setSearching(true)} />
            )}
            <Footer />
          </article>
        </main>

        {!wide && (
        <aside className="hidden xl:block">
          <div className="sticky top-16 h-[calc(100dvh-4rem)] overflow-y-auto py-10 [scrollbar-width:thin]">{page && <Toc page={page} />}</div>
        </aside>
        )}
      </div>
      )}
    </div>
  );
}

