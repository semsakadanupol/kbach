import { defineIconElement } from './element';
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
 * It registers `<kb-icon>` and lists what it can draw on `window.KbachIcons`. With Kbach's own
 * CDN script on the page, the classes are styled as on any element.
 */
declare global {
  interface Window {
    KbachIcons?: { names: readonly string[]; variants: readonly string[]; animations: readonly string[] };
  }
}

defineIconElement(window);
window.KbachIcons = { names: iconNames, variants: ICON_VARIANTS, animations: ICON_ANIMATIONS };
