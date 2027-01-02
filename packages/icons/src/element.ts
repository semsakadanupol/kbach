import { addElementCss, applySizeAndColor, elementCss, freeContent, putSvg } from './htmlElement';
import { ICON_ANIMATIONS, effectOf, type IconAnimation } from './motion';
import { ensureMotionCss, motionData, motionVars, roleAttrs } from './motionCss';
import { MorphPlayer } from './morphDom';
import { ICON_VARIANTS, iconParts, type IconNode, type IconVariant } from './drawing';
import { HOVER_DURATION, hoverLook, watchHover } from './hover';
import { iconPlan } from './plan';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * `<kb-icon>`'s own look (htmlElement.ts). Fill, stroke and stroke width are set here, on `<kb-icon>`,
 * not as the svg's attributes: an attribute beats an inherited value, so a class on `<kb-icon>`
 * (`stroke-1`, `fill-current`) would never reach the svg.
 */
export const ICON_ELEMENT_CSS = elementCss('kb-icon', 'fill:none;stroke:currentColor;stroke-width:1.5');

const STYLE_ID = 'kb-icon-style';
let drawn = 0;

/** A plan's nodes as SVG elements. */
function build(doc: Document, nodes: IconNode[], animate: IconAnimation | undefined, count: number): Element[] {
  return nodes.map((node) => {
    const el = doc.createElementNS(SVG_NS, node.tag);
    for (const [k, v] of Object.entries(node.attrs)) el.setAttribute(k, String(v));
    const extra = roleAttrs(node, animate, count);
    if (extra.class) el.setAttribute('class', extra.class);
    if (extra.pathLength) el.setAttribute('pathLength', String(extra.pathLength));
    for (const [k, v] of Object.entries(extra.style ?? {})) (el as SVGElement).style.setProperty(k, v);
    if (node.children) el.append(...build(doc, node.children, animate, count));
    return el;
  });
}

const number = (value: string | null) => (value === null || value.trim() === '' || isNaN(Number(value)) ? undefined : Number(value));

/**
 * Registers `<kb-icon name="home">`: it draws the named icon as an inline svg, 1em square and
 * `currentColor`, so classes size and color it like text. Attributes:
 *
 *   name          which icon; another name redraws it, an unknown one draws nothing
 *   size          24 (pixels) or any CSS length; a class or a style wins over it
 *   color         any CSS color; the same
 *   label         what it means, for screen readers (role="img"); without one they skip it
 *   variant       outline (the default), solid or duotone
 *   hover         another look while the button, link or `group` around it is hovered, pressed or focused
 *   tone          duotone's tint and sparkle's stars: a color (the icon's own at 20% without one)
 *   animate       auto (the icon's own motion, and what an empty one means), draw, fill, pop, sparkle, spin, pulse, beat, bounce, shake, wiggle, float or ping
 *   morph         a new name or variant grows out of the old one, over `duration` (about half a second)
 *   trigger       always (the default), hover (the icon, or the button, link or `group` around it), group-hover or in-view
 *   repeat        "true" or empty to loop, "false" for once, or a number of times
 *   duration      one round, in ms
 *   delay         before it starts, in ms
 *
 * Safe to call more than once. The CDN script (cdn.ts) calls it for you.
 */
export function defineIconElement(win: Window & typeof globalThis = window): void {
  if (win.customElements.get('kb-icon')) return;
  const doc = win.document;
  addElementCss(doc, STYLE_ID, ICON_ELEMENT_CSS);
  ensureMotionCss(doc);

  class KbIcon extends win.HTMLElement {
    private seen = false;
    private observer?: IntersectionObserver;
    private player?: MorphPlayer;
    private over = false;
    private stopHover?: () => void;
    private readonly maskId = 'kbi' + ++drawn;

    static get observedAttributes() {
      return ['name', 'size', 'color', 'label', 'variant', 'hover', 'tone', 'animate', 'trigger', 'repeat', 'duration', 'delay', 'morph'];
    }

    connectedCallback() {
      this.draw();
      this.watchHover();
      freeContent(this);
    }

    disconnectedCallback() {
      this.observer?.disconnect();
      this.observer = undefined;
      this.player?.stop();
      this.player = undefined;
      this.stopHover?.();
      this.stopHover = undefined;
      this.over = false;
    }

    attributeChangedCallback(name: string, before: string | null, after: string | null) {
      if (!this.isConnected || before === after) return;
      if (name === 'size' || name === 'color') return applySizeAndColor(this);
      this.draw();
      this.watchHover();
    }

    private animation(): IconAnimation | undefined {
      const animate = this.getAttribute('animate') === '' ? 'auto' : this.getAttribute('animate');
      return ICON_ANIMATIONS.find((known) => known === animate);
    }

    /** Listens to the button around it while it has a `hover` look, or moves on hover. */
    private watchHover() {
      const wanted = !!hoverLook(this.getAttribute('hover')) || (this.getAttribute('trigger') === 'hover' && !!this.animation());
      if (wanted === !!this.stopHover) return;
      this.stopHover?.();
      this.stopHover = undefined;
      this.over = false;
      if (!wanted) return;
      this.stopHover = watchHover(this, (over) => {
        this.over = over;
        if (hoverLook(this.getAttribute('hover'))) this.draw();
        else this.querySelector('svg')?.toggleAttribute('data-kb-over', over);
      });
    }

    private draw() {
      applySizeAndColor(this);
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

      const variant = this.getAttribute('variant') as IconVariant | null;
      const playing = this.animation();
      const hover = hoverLook(this.getAttribute('hover'));
      const look = {
        name: this.getAttribute('name') ?? '',
        variant: (this.over && hover) || (variant && (ICON_VARIANTS as readonly string[]).includes(variant) ? variant : ('outline' as const)),
        tone: this.getAttribute('tone') ?? undefined,
      };
      const nodes = iconPlan(look.name, { ...look, id: this.maskId, effect: effectOf(playing) });
      if (!nodes) {
        this.player?.stop();
        putSvg(this);
        return;
      }
      const svg = doc.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      if (playing) {
        // again here, not only at define time: a page may have taken its own copy away since
        ensureMotionCss(doc, playing === 'auto' ? look.name : undefined);
        svg.setAttribute('data-kb-animate', playing);
        const trigger = this.getAttribute('trigger');
        const again = this.getAttribute('repeat');
        const repeat = again === null ? undefined : again === '' || again === 'true' ? true : again === 'false' ? false : number(again);
        for (const [k, v] of Object.entries(motionData(playing, look.name, look.variant, { trigger, repeat }))) svg.setAttribute(k, v);
        if (trigger && trigger !== 'always') svg.setAttribute('data-kb-trigger', trigger);
        if (trigger === 'hover') svg.toggleAttribute('data-kb-over', this.over);
        const vars = motionVars({
          repeat,
          duration: number(this.getAttribute('duration')),
          delay: number(this.getAttribute('delay')),
        }, playing, look.name);
        for (const [k, v] of Object.entries(vars)) svg.style.setProperty(k, v);
        if (trigger === 'in-view') this.watch(svg);
      }
      const drawing = build(doc, nodes, playing, iconParts(look.name)?.length ?? 1);
      const morph = this.hasAttribute('morph') && this.getAttribute('morph') !== 'false';
      if (!morph && !hover) {
        this.player?.stop();
        this.player = undefined;
        svg.append(...drawing);
        putSvg(this, svg);
        return;
      }
      const now = doc.createElementNS(SVG_NS, 'g');
      now.setAttribute('data-kb-now', '');
      now.append(...drawing);
      svg.append(now);
      // the pointer stays on this element: each change puts a new svg in, and a browser loses track
      // of a pointer (a finger above all) whose element went away
      if (hover) svg.style.pointerEvents = 'none';
      putSvg(this, svg);
      if (this.player) this.player.change(svg, look, number(this.getAttribute('duration')) ?? (morph ? undefined : HOVER_DURATION));
      else this.player = new MorphPlayer(this.maskId + 'm', look);
    }

    /** in-view: plays once the icon is on screen, then stays played (a redraw keeps that). */
    private watch(svg: SVGSVGElement) {
      if (this.seen || typeof win.IntersectionObserver !== 'function') {
        this.seen = true;
        svg.setAttribute('data-kb-seen', '');
        return;
      }
      this.observer?.disconnect();
      this.observer = new win.IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          this.seen = true;
          this.querySelector('svg')?.setAttribute('data-kb-seen', '');
          this.observer?.disconnect();
        },
        { threshold: 0.4 },
      );
      this.observer.observe(this);
    }
  }

  win.customElements.define('kb-icon', KbIcon);
}
