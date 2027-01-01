import { BRAND_VARIANTS, brandNames } from './brands';
import { defineBrandElement } from './brandsElement';

/**
 * The logos, `dist/kb-brands.js`, for a plain HTML page. The CDN script (cdn.ts) loads it by
 * itself when the page has a `<kb-brand>`. A page with logos and no icons can load only this one:
 *
 *   <script src="https://cdn.jsdelivr.net/npm/kbach-icons/dist/kb-brands.js"></script>
 *   <kb-brand name="github" class="size-5"></kb-brand>
 *   <kb-brand name="youtube" variant="badge" label="Our YouTube channel" class="size-8"></kb-brand>
 *
 * It registers `<kb-brand>` (or gives its logos to the one cdn.ts registered) and lists what it can draw on `window.KbachBrands`.
 */
declare global {
  interface Window {
    KbachBrands?: { names: readonly string[]; variants: readonly string[] };
  }
}

defineBrandElement(window);
window.KbachBrands = { names: brandNames, variants: BRAND_VARIANTS };
