import { useSyncExternalStore } from 'react';
import { localHref } from './i18n';

// A tiny History-API router: real URLs (/installation?tab=vite#add-the-plugin), no library.
const listeners = new Set<() => void>();
export const notifyLocation = () => listeners.forEach((l) => l());
window.addEventListener('popstate', notifyLocation);

export function subscribeLocation(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export function usePath(): string {
  return useSyncExternalStore(subscribeLocation, () => window.location.pathname);
}

export function slugFromPath(path: string): string {
  return path.replace(/^\/+|\/+$/g, '');
}

// the page this one was opened from inside the site, for a Back button
let previousPage: string | null = null;

/**
 * The site page this one was opened from (path, query and hash), else null.
 * Recorded by navigate(); a full page load counts a link from this site too.
 */
export function previousSitePage(): string | null {
  if (previousPage !== null) return previousPage;
  if (!document.referrer.startsWith(window.location.origin + '/')) return null;
  const from = new URL(document.referrer);
  return from.pathname === window.location.pathname ? null : from.pathname + from.search + from.hash;
}

/**
 * Navigates within the site. Scrolls to the #hash, or to the top. A link
 * written as /installation stays in the page's language (/km/installation on
 * a Khmer page); `exact` goes where it says (the language switch).
 */
export function navigate(href: string, { replace = false, exact = false } = {}) {
  const url = new URL(exact ? href : localHref(href), window.location.href);
  const samePage = url.pathname === window.location.pathname;
  const next = url.pathname + url.search + url.hash;
  if (url.href !== window.location.href) {
    if (replace) history.replaceState(null, '', next);
    else {
      if (!samePage) previousPage = window.location.pathname + window.location.search + window.location.hash;
      history.pushState(null, '', next);
    }
  }
  notifyLocation();
  requestAnimationFrame(() => {
    const target = url.hash ? document.getElementById(decodeURIComponent(url.hash.slice(1))) : null;
    if (target && samePage) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (target) scrollToHashTarget(target);
    else if (!samePage) window.scrollTo(0, 0);
  });
}

/**
 * Scrolls `target` to the top of the view and keeps it there while a page
 * that just opened finishes loading (previews and reference tables can still
 * change size above it). Stops after a few seconds, or as soon as the reader
 * scrolls, taps or presses a key themselves.
 */
export function scrollToHashTarget(target: Element) {
  target.scrollIntoView({ block: 'start' });
  const stop = () => {
    clearTimeout(timer);
    ro.disconnect();
    for (const e of USER_SCROLL) window.removeEventListener(e, stop, true);
  };
  const ro = new ResizeObserver(() => target.scrollIntoView({ block: 'start' }));
  ro.observe(document.body);
  const timer = setTimeout(stop, 3000);
  for (const e of USER_SCROLL) window.addEventListener(e, stop, { capture: true, passive: true });
}

const USER_SCROLL = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;

/** Click handler for <a>: keeps internal links in the app, lets the rest through. */
export function onLinkClick(e: React.MouseEvent<HTMLAnchorElement>) {
  const a = e.currentTarget;
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (a.target === '_blank' || a.origin !== window.location.origin) return;
  e.preventDefault();
  // (a link marked data-exact, the language switch, isn't put in the page's language)
  navigate(a.pathname + a.search + a.hash, { exact: a.dataset.exact !== undefined });
}
