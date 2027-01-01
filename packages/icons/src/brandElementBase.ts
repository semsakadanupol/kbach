import type { BrandNode } from './brands';

// `<kb-brand>` without the logos, which are another 840 KB: this file must not import anything but
// types from brands.ts. The logos come with defineBrandElement (brandsElement.ts), at once or later.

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

/** A logo's nodes, for what the element's attributes say; undefined for a name nobody has. */
export type DrawBrand = (name: string, variant: string | null, id: string) => BrandNode[] | undefined;

interface BrandElement extends CustomElementConstructor {
  /** The logos are here: draws every `<kb-brand>` that waits for them. */
  drawWith(draw: DrawBrand): void;
}

/**
 * Registers `<kb-brand>`, or gives the one already there its logos. Without `draw` it has its size
 * and its label, and calls `needed` when the first one is on the page.
 */
export function registerBrandElement(win: Window & typeof globalThis, draw?: DrawBrand, needed?: () => void): void {
  const known = win.customElements.get('kb-brand') as BrandElement | undefined;
  if (known) {
    if (draw) known.drawWith?.(draw);
    return;
  }
  const doc = win.document;
  if (!doc.getElementById(STYLE_ID)) {
    const style = doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = BRAND_ELEMENT_CSS;
    (doc.head ?? doc.documentElement).appendChild(style);
  }

  let count = 0;
  const waiting = new Set<KbBrand>();
  class KbBrand extends win.HTMLElement {
    // each element's gradients get ids of their own: a hidden one's would paint nothing
    private readonly uid = `kb-brand${++count}`;

    static get observedAttributes() {
      return ['name', 'variant', 'label'];
    }

    static drawWith(logos: DrawBrand) {
      if (draw) return;
      draw = logos;
      for (const el of waiting) el.draw();
      waiting.clear();
    }

    connectedCallback() {
      this.draw();
    }

    disconnectedCallback() {
      waiting.delete(this);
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
      if (!draw) {
        waiting.add(this);
        needed?.();
        needed = undefined;
        return;
      }
      const nodes = draw(this.getAttribute('name') ?? '', this.getAttribute('variant'), this.uid);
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
