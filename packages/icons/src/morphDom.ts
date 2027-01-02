import { Morph, type Look } from './morph';
import type { IconNode } from './drawing';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Makes an element's children the given nodes, keeping the ones already there. */
function patch(parent: Element, nodes: IconNode[]): void {
  nodes.forEach((node, k) => {
    let el = parent.children[k];
    if (!el || el.tagName !== node.tag) {
      const made = parent.ownerDocument.createElementNS(SVG_NS, node.tag);
      if (el) el.replaceWith(made);
      else parent.append(made);
      el = made;
    }
    for (const name of el.getAttributeNames()) if (!(name in node.attrs)) el.removeAttribute(name);
    for (const [name, value] of Object.entries(node.attrs)) if (el.getAttribute(name) !== String(value)) el.setAttribute(name, String(value));
    patch(el, node.children ?? []);
  });
  while (parent.children.length > nodes.length) parent.lastElementChild!.remove();
}

/**
 * Plays an icon's changes on a web page. While one runs, its frames are drawn in a group of its own
 * and the icon's group (`[data-kb-now]`) is hidden: React's elements are never moved or replaced.
 * The icon's group must already hold the new look when `change` is called.
 */
export class MorphPlayer {
  private frame = 0;
  private u = 1;
  private layer?: SVGGElement;
  private now?: SVGElement | null;
  private readonly morph: Morph;

  constructor(id: string, from: Look) {
    this.morph = new Morph(id, from);
  }

  change(svg: SVGSVGElement, to: Look, wanted?: number): void {
    const win = svg.ownerDocument.defaultView;
    const moves = this.morph.change(to, this.u);
    const duration = wanted ?? this.morph.duration;
    this.stop();
    if (!moves || !win || !(duration > 0) || win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const layer = svg.ownerDocument.createElementNS(SVG_NS, 'g');
    layer.setAttribute('data-kb-morph', '');
    // it goes away at the end, so the pointer stays on the icon under it
    layer.setAttribute('pointer-events', 'none');
    this.layer = layer;
    this.now = svg.querySelector<SVGElement>('[data-kb-now]');
    if (this.now) this.now.style.display = 'none';
    svg.append(layer);
    let start: number | undefined;
    const draw = (now: number) => {
      start ??= now;
      this.u = Math.min(1, (now - start) / duration);
      if (this.u >= 1) return this.stop();
      patch(layer, this.morph.at(this.u));
      this.frame = win.requestAnimationFrame(draw);
    };
    this.u = 0;
    patch(layer, this.morph.at(0));
    this.frame = win.requestAnimationFrame(draw);
  }

  /** Ends the change: the icon itself shows again. */
  stop(): void {
    const layer = this.layer;
    this.u = 1;
    if (!layer) return;
    layer.ownerDocument.defaultView?.cancelAnimationFrame(this.frame);
    this.now?.style.removeProperty('display');
    layer.remove();
    this.layer = undefined;
  }
}
