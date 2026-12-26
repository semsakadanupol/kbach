import { BRAND_VARIANTS, brandPlan, type BrandNode, type BrandVariant } from './brands';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * `<kb-brand>`'s own look, at zero specificity (`:where`) so any class wins: `size-6`,
 * `text-gray-12`. Its fill is set here, on `<kb-brand>`, so a `text-*` class colors the mono look.
 */
export const BRAND_ELEMENT_CSS =
  ':where(kb-brand){display:inline-block;width:1em;height:1em;flex-shrink:0;vertical-align:-.125em;fill:currentColor}' +
  ':where(kb-brand)>svg{display:block;width:100%;height:100%}';

const STYLE_ID = 'kb-brand-style';

function build(doc: Document, nodes: BrandNode[]): Element[] {
  return nodes.map((node) => {
    const el = doc.createElementNS(SVG_NS, node.tag);
    for (const [k, v] of Object.entries(node.attrs)) el.setAttribute(k, String(v));
    if (node.children) el.append(...build(doc, node.children));
    return el;
  });
}

/**
 * Registers `<kb-brand name="youtube">`: a brand's logo as an inline svg, 1em square and the
 * text's color, so classes size and color it like text. Attributes:
 *
 *   name     which brand; another name redraws it, an unknown one draws nothing
 *   variant  mono (the default), brand (its own color) or badge (on a rounded square of it)
 *   label    what it means, for screen readers (role="img"); without one they skip it
 *
 * Safe to call more than once. The brands' CDN script (brandsCdn.ts) calls it for you. Each
 * logo is its owner's trademark: see BRANDS.md.
 */
export function defineBrandElement(win: Window & typeof globalThis = window): void {
  if (win.customElements.get('kb-brand')) return;
  const doc = win.document;
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = BRAND_ELEMENT_CSS;
    (doc.head ?? doc.documentElement).appendChild(style);
  }

  let count = 0;
  class KbBrand extends win.HTMLElement {
    // each element's gradients get ids of their own: a hidden one's would paint nothing
    private readonly uid = `kb-brand${++count}`;

    static get observedAttributes() {
      return ['name', 'variant', 'label'];
    }

    connectedCallback() {
      this.draw();
    }

    attributeChangedCallback() {
      if (this.isConnected) this.draw();
    }

    private draw() {
      const label = this.getAttribute('label');
      if (label) {
        this.setAttribute('role', 'img');
        this.setAttribute('aria-label', label);
        this.removeAttribute('aria-hidden');
      } else {
        if (this.getAttribute('role') === 'img') this.removeAttribute('role');
        this.removeAttribute('aria-label');
        this.setAttribute('aria-hidden', 'true');
      }
      const variant = this.getAttribute('variant') as BrandVariant | null;
      const look = variant && (BRAND_VARIANTS as readonly string[]).includes(variant) ? variant : 'mono';
      const nodes = brandPlan(this.getAttribute('name') ?? '', look, { id: this.uid });
      if (!nodes) {
        this.replaceChildren();
        return;
      }
      const svg = doc.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      svg.append(...build(doc, nodes));
      this.replaceChildren(svg);
    }
  }

  win.customElements.define('kb-brand', KbBrand);
}
