import { hrefFor, neighbors } from '../docs';
import { onLinkClick } from '../router';
import { ArrowLeftIcon, ArrowRightIcon } from './icons';
import { useLocale, useT } from '../i18n';

export function Pager({ slug }: { slug: string }) {
  const t = useT();
  const { prev, next } = neighbors(slug, useLocale());
  return (
    <nav aria-label={t('Previous and next page')} className="mt-8 grid gap-3 sm:grid-cols-2">
      {prev ? (
        <a
          href={hrefFor(prev.slug)}
          onClick={onLinkClick}
          className="group rounded-2xl border border-line bg-card/60 p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-gold/60 hover:bg-card hover:shadow-lg hover:shadow-gold/10"
        >
          <span className="flex items-center gap-1.5 text-xs text-faint">
            <ArrowLeftIcon className="transition-transform group-hover:-translate-x-0.5" /> {t('Previous')} · {t(prev.section)}
          </span>
          <span className="mt-1.5 block text-lg font-semibold text-ink group-hover:text-accent">{prev.title}</span>
        </a>
      ) : (
        <span />
      )}
      {next && (
        <a
          href={hrefFor(next.slug)}
          onClick={onLinkClick}
          className="group rounded-2xl border border-line bg-card/60 p-5 text-right shadow-sm transition hover:-translate-y-0.5 hover:border-gold/60 hover:bg-card hover:shadow-lg hover:shadow-gold/10"
        >
          <span className="flex items-center justify-end gap-1.5 text-xs text-faint">
            {t(next.section)} · {t('Next')} <ArrowRightIcon className="transition-transform group-hover:translate-x-0.5" />
          </span>
          <span className="mt-1.5 block text-lg font-semibold text-ink group-hover:text-accent">{next.title}</span>
        </a>
      )}
    </nav>
  );
}
