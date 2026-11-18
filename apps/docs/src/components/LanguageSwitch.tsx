import { clsx } from '@kbach/react';
import { LANGUAGES, hrefIn, useLocale, useT } from '../i18n';
import { onLinkClick, usePath } from '../router';

/**
 * EN | ខ្មែរ: the same page in the other language (its tab and #section
 * kept). data-exact: the router takes the link as written, not into the
 * page's language.
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const t = useT();
  usePath(); // (re-render on navigation, so the links follow the page)
  return (
    <nav aria-label={t('Language')} className={clsx('flex items-center gap-0.5 rounded-full border border-line bg-panel p-0.5', className)}>
      {LANGUAGES.map((l) => {
        const on = l.locale === locale;
        return (
          <a
            key={l.locale}
            href={hrefIn(l.locale)}
            onClick={onLinkClick}
            data-exact=""
            hrefLang={l.locale}
            lang={l.locale}
            title={l.name}
            aria-current={on ? 'true' : undefined}
            className={clsx(
              'rounded-full px-2.5 py-1 text-xs font-semibold transition-colors',
              on ? 'bg-card text-ink shadow-xs ring-1 ring-line' : 'text-muted hover:text-ink',
            )}
          >
            {l.label}
          </a>
        );
      })}
    </nav>
  );
}
