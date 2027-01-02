// @vitest-environment jsdom
import { describe, it, expect, beforeAll } from 'vitest';
import { defineIconElement, ICON_ELEMENT_CSS } from './element';
import { ICON_MOTION_CSS } from './motionCss';
import { ICON_PATHS } from './paths';

beforeAll(() => defineIconElement(window));

const icon = (html: string) => {
  document.body.innerHTML = html;
  return document.body.firstElementChild as HTMLElement;
};
const drawn = (el: Element) => [...el.querySelectorAll('svg > path, svg > g > path')].map((p) => p.getAttribute('d')).join('');

describe('<kb-icon>', () => {
  it('draws the named icon as an svg, and leaves its classes alone', () => {
    const el = icon('<kb-icon name="home" class="size-5 text-ink"></kb-icon>');
    const svg = el.querySelector('svg')!;
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(drawn(el)).toBe(ICON_PATHS.home);
    expect(el.className).toBe('size-5 text-ink');
  });

  it('redraws when its name changes, and draws nothing for an unknown name', () => {
    const el = icon('<kb-icon name="home"></kb-icon>');
    el.setAttribute('name', 'bell');
    expect(drawn(el)).toBe(ICON_PATHS.bell);
    el.setAttribute('name', 'nope');
    expect(el.children.length).toBe(0);
  });

  it('is hidden from screen readers unless it has a label', () => {
    const el = icon('<kb-icon name="bell"></kb-icon>');
    expect(el.getAttribute('aria-hidden')).toBe('true');
    el.setAttribute('label', 'Notifications');
    expect(el.getAttribute('role')).toBe('img');
    expect(el.getAttribute('aria-label')).toBe('Notifications');
    expect(el.hasAttribute('aria-hidden')).toBe(false);
  });

  it('leaves fill, stroke and stroke width to CSS on <kb-icon>, so its classes reach the svg', () => {
    const svg = icon('<kb-icon name="bell"></kb-icon>').querySelector('svg')!;
    for (const attr of ['fill', 'stroke', 'stroke-width']) expect(svg.hasAttribute(attr), attr).toBe(false);
    expect(ICON_ELEMENT_CSS).toContain('fill:none;stroke:currentColor;stroke-width:1.5}}');
  });

  it('adds its style, in the first layer of the page, and the animations once, however often it is defined', () => {
    defineIconElement(window);
    expect(document.querySelectorAll('#kb-icon-style').length).toBe(1);
    expect(document.getElementById('kb-icon-style')!.textContent).toBe(ICON_ELEMENT_CSS);
    // Tailwind's classes are in layers: outside one, or in a later one, this would beat size-6
    expect(ICON_ELEMENT_CSS.startsWith('@layer kbach-icons{:where(kb-icon){display')).toBe(true);
    expect(document.head.firstElementChild!.id).toBe('kb-icon-style');
    expect(document.querySelectorAll('#kb-icon-motion').length).toBe(1);
    expect(document.getElementById('kb-icon-motion')!.textContent).toBe(ICON_MOTION_CSS);
  });

  it("puts the animations back when an animated icon draws and the page's own copy has gone", () => {
    document.getElementById('kb-icon-motion')!.remove();
    icon('<kb-icon name="bell" animate="wiggle"></kb-icon>');
    expect(document.querySelectorAll('#kb-icon-motion').length).toBe(1);
  });

  it('draws solid with a mask of its own, so two on a page never share one', () => {
    document.body.innerHTML = '<kb-icon name="check-circle" variant="solid"></kb-icon><kb-icon name="check-circle" variant="solid"></kb-icon>';
    const masks = [...document.querySelectorAll('mask')].map((m) => m.id);
    expect(masks.length).toBe(2);
    expect(new Set(masks).size).toBe(2);
    const group = document.querySelector('kb-icon g[mask]')!;
    expect(group.getAttribute('mask')).toBe(`url(#${masks[0]})`);
    expect(group.querySelector('path')!.getAttribute('fill')).toBe('currentColor');
  });

  it('tints duotone in its tone', () => {
    const tone = icon('<kb-icon name="heart" variant="duotone" tone="#f43"></kb-icon>').querySelector('[fill-rule]')!;
    expect(tone.getAttribute('fill')).toBe('#f43');
  });

  it('animates by attribute: the name, the trigger, and the options as variables', () => {
    const svg = icon('<kb-icon name="bell" animate="wiggle" trigger="hover" repeat="3" duration="900" delay="200"></kb-icon>').querySelector('svg')!;
    expect(svg.getAttribute('data-kb-animate')).toBe('wiggle');
    expect(svg.getAttribute('data-kb-trigger')).toBe('hover');
    expect(svg.style.getPropertyValue('--kb-icon-repeat')).toBe('3');
    expect(svg.style.getPropertyValue('--kb-icon-duration')).toBe('900ms');
    expect(svg.style.getPropertyValue('--kb-icon-delay')).toBe('200ms');
  });

  it('gives draw a pathLength of 1 on every line, each with its place', () => {
    const paths = [...icon('<kb-icon name="bell" animate="draw"></kb-icon>').querySelectorAll('path')];
    expect(paths.map((p) => p.getAttribute('pathLength'))).toEqual(['1', '1']);
    expect(paths.map((p) => p.style.getPropertyValue('--kb-from'))).toEqual(['1.04px', '1.84px']);
    expect(paths.map((p) => p.getAttribute('class'))).toEqual(['kb-p', 'kb-p']);
  });

  it("plays an icon's own motion, its CSS added once for each icon that does", () => {
    icon('<div><kb-icon name="bell" animate="auto"></kb-icon><kb-icon name="bell" animate="auto"></kb-icon></div>');
    expect(document.querySelectorAll('#kb-own-bell').length).toBe(1);
    expect(document.querySelector('kb-icon svg')!.getAttribute('data-kb-own')).toBe('bell');
    expect(document.querySelectorAll('kb-icon:first-child .kb-i0').length).toBe(1);
    expect(document.getElementById('kb-own-trash')).toBeNull();
  });

  it('brings a solid icon in with water, resting full, and an outline by fill, resting empty', () => {
    const solid = icon('<kb-icon name="heart" variant="solid" animate="draw"></kb-icon>').querySelector('svg')!;
    expect(solid.getAttribute('data-kb-water')).toBe('full');
    expect(solid.querySelectorAll('clipPath').length).toBe(3);
    expect(icon('<kb-icon name="heart" animate="fill"></kb-icon>').querySelector('svg')!.getAttribute('data-kb-water')).toBe('empty');
    // nothing to fill in an arrow: its lines are drawn, and that's all
    expect(icon('<kb-icon name="arrow-left" variant="solid" animate="draw"></kb-icon>').querySelector('clipPath')).toBeNull();
  });

  it('morphs to a new name over its own group, then shows the new icon', async () => {
    const el = icon('<kb-icon name="sun" morph duration="60"></kb-icon>');
    expect(el.querySelector('[data-kb-morph]')).toBeNull(); // nothing to come from yet
    el.setAttribute('name', 'moon');
    expect(el.querySelectorAll('[data-kb-morph] path').length).toBeGreaterThan(1);
    expect(el.querySelector<SVGElement>('[data-kb-now]')!.style.display).toBe('none');
    await new Promise((r) => setTimeout(r, 250));
    expect(el.querySelector('[data-kb-morph]')).toBeNull();
    expect(el.querySelector<SVGElement>('[data-kb-now]')!.style.display).toBe('');
    expect([...el.querySelectorAll('path')].map((p) => p.getAttribute('d')).join('')).toBe(ICON_PATHS.moon);
  });

  it('ignores an animation it does not know, and adds stars for sparkle', () => {
    expect(icon('<kb-icon name="bell" animate="explode"></kb-icon>').querySelector('svg')!.hasAttribute('data-kb-animate')).toBe(false);
    expect(icon('<kb-icon name="gem" animate="sparkle"></kb-icon>').querySelectorAll('.kb-star').length).toBe(3);
  });

  it('plays in-view at once where the page cannot watch for it (no IntersectionObserver)', () => {
    expect(icon('<kb-icon name="bell" animate="draw" trigger="in-view"></kb-icon>').querySelector('svg')!.hasAttribute('data-kb-seen')).toBe(true);
  });
});
