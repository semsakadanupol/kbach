// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { defineBrandElement } from './brandsElement';
import { BrandIcon } from './brandsReact';
import { defineIconElement } from './element';
import { Icon } from './react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => {
  defineIconElement(window);
  defineBrandElement(window);
});

const page = (html: string) => {
  document.body.innerHTML = html;
  return document.body;
};

describe.each(['kb-icon name="bell"', 'kb-brand name="github"'])('<%s>', (tag) => {
  const name = tag.split(' ')[0];

  it('takes a size and a color without any CSS, as variables a class wins over', () => {
    const el = page(`<${tag} size="24" color="crimson"></${name}>`).firstElementChild as HTMLElement;
    const css = (v: string) => el.style.getPropertyValue(v);
    expect([css('--kb-icon-size'), css('--kb-icon-color')]).toEqual(['24px', 'crimson']);
    el.setAttribute('size', '2rem');
    el.removeAttribute('color');
    expect([css('--kb-icon-size'), css('--kb-icon-color')]).toEqual(['2rem', '']);
  });

  it('written as <… />, leaves what follows where it was written', () => {
    const box = page(`<p>before <${tag} /> Settings <b>now</b></p>`).firstElementChild!;
    expect(box.textContent).toBe('before  Settings now');
    const el = box.querySelector(name)!;
    expect([...el.childNodes].map((n) => n.nodeName)).toEqual(['svg']);
    expect(box.lastElementChild!.nodeName).toBe('B');
  });

  it('several of them in a row come out in order', () => {
    const box = page(`<div><${tag} /> one <${tag} /> two <i>three</i></div>`).firstElementChild!;
    expect([...box.children].map((c) => c.localName)).toEqual([name, name, 'i']);
    expect(box.textContent!.replace(/\s+/g, ' ')).toBe(' one two three');
  });

  it('keeps what is inside when it draws again while the page is still being read', () => {
    Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
    const box = page(`<div><${tag} /><p>after</p></div>`).firstElementChild!;
    const el = box.firstElementChild!;
    el.setAttribute('label', 'New');
    el.setAttribute('name', 'nope');
    expect(el.querySelector('p')).not.toBeNull();
    delete (document as { readyState?: string }).readyState;
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(box.lastElementChild!.textContent).toBe('after');
  });

  it('drawn from a copy of a drawn one, has one svg', () => {
    const el = page(`<${tag}></${name}>`).firstElementChild!;
    document.body.append(el.cloneNode(true));
    expect(document.body.lastElementChild!.querySelectorAll(':scope > svg').length).toBe(1);
  });
});

describe('animate and trigger="hover"', () => {
  const point = (el: Element, type: string) => act(async () => void el.dispatchEvent(new Event(type)));
  const ways = {
    '<kb-icon>': async () => void page('<button>Settings <kb-icon name="settings" animate trigger="hover"></kb-icon></button>'),
    '<Icon>': async () => {
      page('<button>Settings <i id="root"></i></button>');
      await act(async () => createRoot(document.getElementById('root')!).render(<Icon name="settings" animate trigger="hover" />));
    },
  };
  it.each(Object.entries(ways))('on %s: its own motion, while the button around it is hovered', async (_name, draw) => {
    await draw();
    const svg = () => document.querySelector('button svg')!;
    const button = document.querySelector('button')!;
    expect(svg().getAttribute('data-kb-animate')).toBe('auto');
    const before = svg();
    expect(svg().hasAttribute('data-kb-over')).toBe(false);
    await point(button, 'pointerenter');
    expect(svg().hasAttribute('data-kb-over')).toBe(true);
    expect(svg()).toBe(before); // (a new svg would start the motion again)
    await point(button, 'pointerleave');
    expect(svg().hasAttribute('data-kb-over')).toBe(false);
  });

  it('fill stays filled on hover: a state the level moves to, and not there and back', () => {
    const svg = (attributes: string) => page(`<kb-icon name="heart" animate="fill" ${attributes}></kb-icon>`).querySelector('svg')!;
    for (const trigger of ['hover', 'group-hover']) expect(svg(`trigger="${trigger}"`).hasAttribute('data-kb-hold'), trigger).toBe(true);
    for (const other of ['', 'trigger="in-view"', 'trigger="hover" repeat', 'trigger="hover" repeat="3"']) expect(svg(other).hasAttribute('data-kb-hold'), other).toBe(false);
    expect(renderToString(<Icon name="heart" animate="fill" trigger="hover" />)).toContain('data-kb-hold=""');
  });

  it('starts and stops listening when trigger changes', async () => {
    await ways['<kb-icon>']();
    const button = document.querySelector('button')!;
    button.querySelector('kb-icon')!.setAttribute('trigger', 'always');
    await point(button, 'pointerenter');
    expect(button.querySelector('svg')!.hasAttribute('data-kb-over')).toBe(false);
  });
});

describe('size in React', () => {
  it('is the width and height, 1em without one', () => {
    expect(renderToString(<Icon name="bell" size={24} color="crimson" />)).toContain('width="24" height="24" color="crimson"');
    expect(renderToString(<Icon name="bell" />)).toContain('width="1em" height="1em"');
    expect(renderToString(<BrandIcon name="github" size="2rem" />)).toContain('width="2rem" height="2rem"');
  });
});
