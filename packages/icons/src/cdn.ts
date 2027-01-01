import { registerBrandElement } from './brandElementBase';
import { defineIconElement } from './element';
import { loadBrands } from './loadBrands';
import { ICON_ANIMATIONS } from './motion';
import { ICON_VARIANTS } from './drawing';
import { iconNames } from './paths';

/**
 * The CDN script, `dist/kb-icons.js`, for a plain HTML page:
 *
 *   <script src="https://cdn.jsdelivr.net/npm/kbach-icons"></script>
 *   <kb-icon name="home" class="size-5 text-ink"></kb-icon>
 *   <kb-icon name="heart" variant="solid" animate="beat" class="text-rose-6"></kb-icon>
 *
 *   <kb-brand name="github" class="size-5"></kb-brand>
 *
 * It registers `<kb-icon>` and lists what it can draw on `window.KbachIcons`. It registers
 * `<kb-brand>` too, but the logos are four times its size, so they're in `kb-brands.js`, which
 * this one loads when the page has its first `<kb-brand>`. With Kbach's own
 * CDN script on the page, the classes are styled as on any element.
 */
declare global {
  interface Window {
    KbachIcons?: { names: readonly string[]; variants: readonly string[]; animations: readonly string[] };
  }
}

// (only known while the script runs)
const tag = document.currentScript as HTMLScriptElement | null;

defineIconElement(window);
registerBrandElement(window, undefined, () => loadBrands(document, tag));
window.KbachIcons = { names: iconNames, variants: ICON_VARIANTS, animations: ICON_ANIMATIONS };
