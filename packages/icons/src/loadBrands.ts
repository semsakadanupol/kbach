/**
 * Where the logos' script is, for a page that loaded the icons' from `src`: beside it
 * (`…/kb-icons.js`), or in the package when the address names only that (`…/npm/kbach-icons@beta`),
 * so the version is always the same.
 */
export function brandsScriptUrl(src: string): string {
  const url = new URL(src);
  const path = url.pathname.replace(/\/$/, '');
  url.pathname = /\.js$/.test(path) ? path.replace(/[^/]*$/, 'kb-brands.js') : path + '/dist/kb-brands.js';
  return url.href;
}

/** Adds the logos' script to the page. `from` is the icons' own tag. */
export function loadBrands(doc: Document, from: { src: string; nonce?: string } | null): void {
  if (!from?.src) {
    console.warn('<kb-brand>: the logos are in kb-brands.js. Load it too, with a <script src> of its own.');
    return;
  }
  const script = doc.createElement('script');
  script.src = brandsScriptUrl(from.src);
  // a page whose rules (CSP) ask for a nonce gave one to the icons' tag
  if (from.nonce) script.nonce = from.nonce;
  script.onerror = () => console.warn('<kb-brand>: the logos didn\u2019t load from ' + script.src);
  (doc.head ?? doc.documentElement).appendChild(script);
}
