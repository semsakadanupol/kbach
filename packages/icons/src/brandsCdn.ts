import { BRAND_VARIANTS, brandNames } from './brands';
import { defineBrandElement } from './brandsElement';

/**
 * The brands' CDN script, `dist/kb-brands.js`, for a plain HTML page. Its own file, so a page
 * without logos doesn't load them:
 *
 *   <script src="https://cdn.jsdelivr.net/npm/@kbach/icons/dist/kb-brands.js"></script>
 *   <kb-brand name="github" class="size-5"></kb-brand>
 *   <kb-brand name="youtube" variant="badge" label="Our YouTube channel" class="size-8"></kb-brand>
 *
 * It registers `<kb-brand>` and lists what it can draw on `window.KbachBrands`.
 */
declare global {
  interface Window {
    KbachBrands?: { names: readonly string[]; variants: readonly string[] };
  }
}

defineBrandElement(window);
window.KbachBrands = { names: brandNames, variants: BRAND_VARIANTS };
