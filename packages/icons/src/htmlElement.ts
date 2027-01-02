// What <kb-icon> and <kb-brand> share: their box, and living in a page with any CSS and any HTML.

/**
 * The CSS of one of the two tags. Its box is in a layer at the top of the page (`addElementCss`), so
 * every class wins over it: Tailwind's are in layers too, and a style outside one would beat them
 * whatever its specificity. `size` and `color` come in as variables, for the same reason.
 *
 * The svg inside is ours alone. Its rule is outside the layer and names the tag, so a page's own
 * `svg { fill: currentColor; height: auto }` doesn't change the drawing.
 */
export const elementCss = (tag: string, paint: string): string =>
  `@layer kbach-icons{:where(${tag}){display:inline-block;width:var(--kb-icon-size,1em);height:var(--kb-icon-size,1em);` +
  `color:var(--kb-icon-color);flex-shrink:0;vertical-align:-.125em;${paint}}}` +
  `${tag}>svg{display:block;width:100%;height:100%;fill:inherit;stroke:inherit;stroke-width:inherit}`;

/** Adds a tag's CSS once, first in the page, which makes its layer the weakest. */
export function addElementCss(doc: Document, id: string, css: string): void {
  if (doc.getElementById(id)) return;
  const style = doc.createElement('style');
  style.id = id;
  style.textContent = css;
  (doc.head ?? doc.documentElement).prepend(style);
}

/** Passes the `size` (a number is pixels, or any CSS length) and `color` attributes on to the CSS. */
export function applySizeAndColor(el: HTMLElement): void {
  const set = (name: string, value: string | null | undefined) => {
    if (value) el.style.setProperty(name, value);
    else if (el.style.getPropertyValue(name)) el.style.removeProperty(name);
  };
  const size = el.getAttribute('size')?.trim();
  set('--kb-icon-size', size && /^\d*\.?\d+$/.test(size) ? size + 'px' : size);
  set('--kb-icon-color', el.getAttribute('color')?.trim());
}

const OURS = 'data-kb-svg';
const isOurs = (node: Node) => node.nodeType === 1 && (node as Element).hasAttribute(OURS);

/** Puts the drawing in the element, in place of the last one, or only takes that away. */
export function putSvg(el: Element, svg?: SVGSVGElement): void {
  for (const child of [...el.children]) if (isOurs(child)) child.remove();
  if (!svg) return;
  svg.setAttribute(OURS, '');
  el.prepend(svg);
}

function moveOut(el: Element): void {
  const rest = [...el.childNodes].filter((node) => !isOurs(node));
  const matters = (node: Node) => node.nodeType === 1 || (node.nodeType === 3 && !!node.textContent?.trim());
  if (rest.some(matters)) el.after(...rest);
}

/**
 * HTML has no `<kb-icon />`: it ignores the slash, and what follows lands inside the element. This
 * moves it back out, behind the icon: at once, or when the page has been read, since until
 * then there's more to come.
 */
export function freeContent(el: Element): void {
  const doc = el.ownerDocument;
  if (doc.readyState !== 'loading') moveOut(el);
  else doc.addEventListener('DOMContentLoaded', () => { if (el.isConnected) moveOut(el); }, { once: true });
}
