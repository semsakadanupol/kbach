import { useEffect, useMemo, useRef, useState } from 'react';
import { clsx } from '@kbach/react';
import { getPage, pagesIn, hrefFor } from '../docs';
import { currentLocale, useT, type Locale } from '../i18n';
import { navigate } from '../router';
import { FileIcon, HashIcon, SearchIcon } from './icons';

interface Hit {
  href: string;
  title: string;
  section: string;
  kind: 'page' | 'heading' | 'text';
  snippet?: string;
  score: number;
}

// One entry per page, per tab and per heading; text matches show a snippet.
// A heading inside a tab links with ?tab=, so the right tab opens. In Khmer a
// page's English title is searchable too (people type the English term).
const entriesCache = new Map<Locale, ReturnType<typeof entriesIn>>();
function entries(locale: Locale) {
  if (!entriesCache.has(locale)) entriesCache.set(locale, entriesIn(locale));
  return entriesCache.get(locale)!;
}
const entriesIn = (locale: Locale) => pagesIn(locale).flatMap((p) => [
  {
    href: hrefFor(p.slug, locale),
    title: p.title,
    section: p.section,
    kind: 'page' as const,
    haystack: (p.title + ' ' + p.description + (locale === 'km' ? ' ' + (getPage(p.slug, 'en')?.title ?? '') : '')).toLowerCase(),
    text: p.text,
  },
  ...p.tabs.map((t) => ({
    href: hrefFor(p.slug, locale) + '?tab=' + t.id,
    title: p.title + ': ' + t.label,
    section: p.section,
    kind: 'page' as const,
    haystack: (t.label + ' ' + t.id.replace(/-/g, ' ') + ' ' + p.title).toLowerCase(),
    text: '',
  })),
  ...p.headings.map((h) => ({
    href: hrefFor(p.slug, locale) + (h.tab ? '?tab=' + h.tab : '') + '#' + h.id,
    title: h.text,
    section: h.tabLabel ? p.title + ' · ' + h.tabLabel : p.title,
    kind: 'heading' as const,
    haystack: (h.text + (h.tabLabel ? ' ' + h.tabLabel : '')).toLowerCase(),
    text: '',
  })),
]);

function search(q: string): Hit[] {
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: Hit[] = [];
  for (const e of entries(currentLocale())) {
    let score = 0;
    let all = true;
    for (const w of words) {
      const at = e.haystack.indexOf(w);
      if (at === 0) score += 12;
      else if (at > 0) score += /\W/.test(e.haystack[at - 1]) ? 8 : 4;
      else all = false;
    }
    if (all) {
      hits.push({ href: e.href, title: e.title, section: e.section, kind: e.kind, score: score + (e.kind === 'page' ? 3 : 0) });
      continue;
    }
    // fall back to the page body
    if (e.kind === 'page') {
      const body = e.text.toLowerCase();
      if (words.every((w) => body.includes(w))) {
        const at = body.indexOf(words[0]);
        const start = Math.max(0, at - 40);
        const snippet = (start > 0 ? '…' : '') + e.text.slice(start, at + 80).replace(/\s+/g, ' ').trim() + '…';
        hits.push({ href: e.href, title: e.title, section: e.section, kind: 'text', snippet, score: 1 });
      }
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 12);
}

export function SearchButton({ onOpen }: { onOpen: () => void }) {
  const t = useT();
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex h-9 w-full max-w-sm items-center gap-2.5 rounded-lg border border-line bg-panel pl-3 pr-1.5 text-sm text-faint transition-colors hover:border-gold/50 hover:text-muted focus-visible:outline-2 focus-visible:outline-gold"
    >
      <SearchIcon className="text-base" />
      <span className="min-w-0 flex-1 truncate text-left">{t('Search the docs…')}</span>
      <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded-md border border-line bg-card px-1.5 py-0.5 font-mono text-[11px] text-muted">
        {mac ? '⌘' : 'Ctrl'} K
      </kbd>
    </button>
  );
}

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const hits = useMemo(() => search(q), [q]);

  useEffect(() => {
    if (open) {
      setQ('');
      setSel(0);
      requestAnimationFrame(() => input.current?.focus());
    }
  }, [open]);
  useEffect(() => setSel(0), [q]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  if (!open) return null;

  const go = (hit: Hit | undefined) => {
    if (!hit) return;
    onClose();
    navigate(hit.href);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label={t('Search')}>
      <div className="absolute inset-0 bg-scrim/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-line bg-card shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <SearchIcon className="text-lg text-faint" />
          <input
            ref={input}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSel((s) => Math.min(s + 1, hits.length - 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSel((s) => Math.max(s - 1, 0));
              } else if (e.key === 'Enter') go(hits[sel]);
              else if (e.key === 'Escape') onClose();
            }}
            placeholder={t('Search pages and sections')}
            aria-label={t('Search')}
            className="h-14 flex-1 bg-transparent text-base text-ink placeholder:text-faint outline-none"
          />
          <kbd className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[11px] text-faint">Esc</kbd>
        </div>
        {q && (
          <ul ref={list} className="max-h-[60vh] overflow-y-auto p-2" role="listbox">
            {hits.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted">{t('No results for')} “{q}”</li>}
            {hits.map((h, i) => (
              <li key={h.href + h.kind} role="option" aria-selected={i === sel}>
                <a
                  href={h.href}
                  onClick={(e) => {
                    e.preventDefault();
                    go(h);
                  }}
                  onMouseMove={() => setSel(i)}
                  className={clsx('flex items-start gap-3 rounded-lg px-3 py-2.5', i === sel ? 'bg-gold/12 text-ink' : 'text-muted')}
                >
                  <span className={clsx('mt-0.5 text-base', i === sel ? 'text-accent' : 'text-faint')}>{h.kind === 'heading' ? <HashIcon /> : <FileIcon />}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-ink">{h.title}</span>
                    <span className="block truncate text-xs text-faint">{h.snippet ?? h.section}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {!q && (
          <div className="p-4">
            <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-[0.08em] text-faint">{t('Popular')}</p>
            <div className="flex flex-wrap gap-2">
              {['installation', 'dark-mode', 'colors', 'configuration', 'playground'].map((slug) => {
                const p = getPage(slug);
                return p ? (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => go({ href: hrefFor(slug), title: p.title, section: '', kind: 'page', score: 0 })}
                    className="rounded-full border border-line px-3 py-1 text-[13px] text-muted transition-colors hover:border-gold/60 hover:text-ink"
                  >
                    {p.title}
                  </button>
                ) : null;
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
