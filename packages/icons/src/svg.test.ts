// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { iconSvg } from './svg';
import { brandSvg } from './brands';
import { iconNames } from './paths';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Icon } from './react';

const parse = (text: string) => new DOMParser().parseFromString(text, 'image/svg+xml');

describe('iconSvg', () => {
  it('is a whole .svg file: xmlns, the box, the round 1.5px lines in currentColor', () => {
    const svg = iconSvg('home')!;
    const doc = parse(svg);
    expect(doc.querySelector('parsererror')).toBeNull();
    const root = doc.documentElement;
    expect(root.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg');
    expect([root.getAttribute('width'), root.getAttribute('viewBox'), root.getAttribute('stroke'), root.getAttribute('stroke-width'), root.getAttribute('stroke-linecap')]).toEqual(['24', '0 0 24 24', 'currentColor', '1.5', 'round']);
    expect(root.querySelectorAll('path').length).toBeGreaterThan(0);
  });

  it('parses for every icon in every look', () => {
    for (const name of iconNames) for (const variant of ['outline', 'solid', 'duotone'] as const) expect(parse(iconSvg(name, { variant })!).querySelector('parsererror'), name + ' ' + variant).toBeNull();
  }, 120_000); // 750 files through jsdom's parser

  it('names its masks after the icon and look, and points at them', () => {
    const doc = parse(iconSvg('camera', { variant: 'solid' })!);
    const ids = [...doc.querySelectorAll('mask')].map((m) => m.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.every((id) => id.startsWith('kb-camera-solid-'))).toBe(true);
    const refs = [...doc.querySelectorAll('[mask]')].map((g) => g.getAttribute('mask'));
    expect(refs.every((r) => ids.some((id) => r === `url(#${id})`))).toBe(true);
  });

  it('takes a size, a color, a stroke width and a title, escaped', () => {
    const root = parse(iconSvg('bell', { size: 48, color: '#e11d48', title: 'Bells & "whistles"' })!).documentElement;
    expect([root.getAttribute('width'), root.getAttribute('height'), root.getAttribute('color'), root.getAttribute('stroke-width')]).toEqual(['48', '48', '#e11d48', '1.5']);
    expect(root.querySelector('title')!.textContent).toBe('Bells & "whistles"');
  });

  it('is still unless asked, and marked for its animation as <Icon> marks it', () => {
    expect(iconSvg('bell')).not.toMatch(/data-kb|kb-i\d|class=/);
    for (const animate of ['auto', 'draw', 'fill', 'beat'] as const) {
      const mine = parse(iconSvg('bell', { variant: 'solid', animate, trigger: 'group-hover', repeat: false })!).documentElement;
      const box = document.createElement('div');
      box.innerHTML = renderToStaticMarkup(createElement(Icon, { name: 'bell', variant: 'solid', animate, trigger: 'group-hover', repeat: false }));
      const theirs = box.firstElementChild!;
      const marks = (root: Element) => [root, ...root.querySelectorAll('*')].map((n) => ['class', 'pathLength', 'style', 'data-kb-animate', 'data-kb-own', 'data-kb-trigger', 'data-kb-water'].map((a) => n.getAttribute(a)));
      expect(marks(mine), animate).toEqual(marks(theirs));
    }
  });

  it('has nothing for a name the set lacks', () => {
    expect(iconSvg('no-such-icon')).toBeUndefined();
  });
});

describe('brandSvg', () => {
  it('is a whole .svg file, titled with the brand, in each look', () => {
    const mono = parse(brandSvg('github')!).documentElement;
    expect([mono.getAttribute('xmlns'), mono.getAttribute('fill'), mono.querySelector('title')!.textContent]).toEqual(['http://www.w3.org/2000/svg', 'currentColor', 'GitHub']);
    expect(parse(brandSvg('discord', 'brand')!).querySelector('path')!.getAttribute('fill')).toBe('#5865F2');
    // a full-color logo keeps its gradients, and parses as a file of its own
    const ig = parse(brandSvg('instagram', 'brand')!);
    expect(ig.querySelector('parsererror')).toBeNull();
    expect(ig.querySelector('path')!.getAttribute('fill')).toBe('url(#kb-instagram-0)');
    expect(ig.querySelector('radialGradient#kb-instagram-0')).not.toBeNull();
    const badge = parse(brandSvg('youtube', 'badge', { size: 64 })!).documentElement;
    expect([badge.getAttribute('width'), badge.querySelector('rect')!.getAttribute('fill')]).toEqual(['64', '#FF0000']);
    expect(brandSvg('no-such-brand')).toBeUndefined();
  });
});
