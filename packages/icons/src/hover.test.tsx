// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { defineIconElement } from './element';
import { iconPlan } from './plan';
import { Icon } from './react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => defineIconElement(window));

const point = (el: Element, type: string) => act(async () => void el.dispatchEvent(new Event(type)));
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 450)));
/** Which look the icon itself has: solid's drawing isn't outline's. */
const look = (root: Element) => {
  const now = root.querySelector('[data-kb-now]')!;
  const paths = [...now.querySelectorAll('path')].map((p) => p.getAttribute('d') + (p.getAttribute('fill') ?? '')).join('|');
  return (['outline', 'solid', 'duotone'] as const).find((variant) => {
    const flat = (nodes: ReturnType<typeof iconPlan>): string[] => (nodes ?? []).flatMap((n) => [...(n.tag === 'path' ? [String(n.attrs.d) + (n.attrs.fill ?? '')] : []), ...flat(n.children ?? [])]);
    return flat(iconPlan('heart', { id: 'x', variant })).join('|') === paths;
  });
};

const ways = {
  '<kb-icon>': async (inside: string) => {
    document.body.innerHTML = inside.replace('ICON', '<kb-icon name="heart" hover="solid"></kb-icon>');
    return document.body;
  },
  '<Icon>': async (inside: string) => {
    document.body.innerHTML = inside.replace('ICON', '<i id="root"></i>');
    await act(async () => createRoot(document.getElementById('root')!).render(<Icon name="heart" hover="solid" />));
    return document.body;
  },
};

describe.each(Object.entries(ways))('hover on %s', (_name, draw) => {
  it('changes with the button around it, growing out of the other look, and back', async () => {
    const button = (await draw('<button>Like ICON</button>')).querySelector('button')!;
    expect(look(button)).toBe('outline');
    await point(button, 'pointerenter');
    expect(look(button)).toBe('solid');
    expect(button.querySelector('[data-kb-morph]')).not.toBeNull();
    await settle();
    expect(button.querySelector('[data-kb-morph]')).toBeNull();
    await point(button, 'pointerleave');
    expect(look(button)).toBe('outline');
  });

  it('follows a group, and the icon itself with nothing around it', async () => {
    const card = (await draw('<div class="group"><p>ICON</p></div>')).querySelector('.group')!;
    await point(card, 'pointerenter');
    expect(look(card)).toBe('solid');
    const body = await draw('<p>ICON</p>');
    await point(body.querySelector('p')!, 'pointerenter');
    expect(look(body)).toBe('outline');
    await point(body.querySelector('kb-icon, svg')!, 'pointerenter');
    expect(look(body)).toBe('solid');
  });

  it('goes back when the pointer is over something else, even if the button was never told it left', async () => {
    const button = (await draw('<button>ICON</button><p>Text</p>')).querySelector('button')!;
    const over = (el: Element) => act(async () => void el.dispatchEvent(new Event('pointermove', { bubbles: true, composed: true })));
    await point(button, 'pointerenter');
    await over(button.querySelector('svg')!);
    expect(look(button)).toBe('solid');
    await over(document.querySelector('p')!);
    expect(look(button)).toBe('outline');
  });

  it('goes back when a finger lifts, even if the button was never told', async () => {
    const button = (await draw('<button>ICON</button>')).querySelector('button')!;
    await point(button, 'pointerenter');
    await act(async () => void document.dispatchEvent(Object.assign(new Event('pointerup'), { pointerType: 'touch' })));
    expect(look(button)).toBe('outline');
  });

  it('keeps the pointer off the parts a change takes away', async () => {
    const button = (await draw('<button>ICON</button>')).querySelector('button')!;
    await point(button, 'pointerenter');
    for (const part of button.querySelectorAll('[data-kb-now], [data-kb-morph]')) {
      const off = part.closest('[pointer-events="none"]') ?? part.closest('[style*="pointer-events: none"]');
      expect(off).not.toBeNull();
    }
  });

  it('goes back when a finger starts to scroll', async () => {
    const button = (await draw('<button>ICON</button>')).querySelector('button')!;
    await point(button, 'pointerenter');
    await point(button, 'pointercancel');
    expect(look(button)).toBe('outline');
  });
});

describe('hover', () => {
  it('can be added to a <kb-icon>, and taken away under the pointer', async () => {
    const button = (await ways['<kb-icon>']('<button>ICON</button>')).querySelector('button')!;
    const icon = button.firstElementChild!;
    await point(button, 'pointerenter');
    icon.removeAttribute('hover');
    await point(button, 'pointerenter');
    icon.setAttribute('hover', 'duotone');
    await point(button, 'pointerenter');
    expect(look(button)).toBe('duotone');
  });

  it('is not in the page the server sends, and a look it does not know is ignored', () => {
    expect(renderToString(<Icon name="heart" hover="solid" />)).not.toContain('hover');
    expect(renderToString(<Icon name="heart" {...{ hover: 'big' as 'solid' }} />)).toBe(renderToString(<Icon name="heart" />));
  });
});
