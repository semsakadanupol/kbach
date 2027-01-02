import { BRAND_VARIANTS, brandPlan, type BrandVariant } from './brands';
import { registerBrandElement } from './brandElementBase';

export { BRAND_ELEMENT_CSS } from './brandElementBase';

/**
 * Registers `<kb-brand name="youtube">`: a brand's logo as an inline svg, 1em square and the
 * text's color, so classes size and color it like text. Attributes:
 *
 *   name     which brand; another name redraws it, an unknown one draws nothing
 *   variant  mono (the default), brand (its own color) or badge (on a rounded square of it)
 *   size     24 (pixels) or any CSS length; a class or a style wins over it
 *   color    the mono look's, any CSS color; the same
 *   label    what it means, for screen readers (role="img"); without one they skip it
 *
 * Safe to call more than once. The brands' CDN script (brandsCdn.ts) calls it for you. Each
 * logo is its owner's trademark: see BRANDS.md.
 */
export function defineBrandElement(win: Window & typeof globalThis = window): void {
  registerBrandElement(win, (name, variant, id) => {
    const look = (BRAND_VARIANTS as readonly (string | null)[]).includes(variant) ? (variant as BrandVariant) : 'mono';
    return brandPlan(name, look, { id });
  });
}
