// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { act, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { Icon } from './react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Two solid icons alike, under a tree that isn't the same on the server and in the browser
// (as with Expo Router): the server has one wrapper more above them.
const icons = (
  <>
    <Icon name="check-circle" variant="solid" />
    <Icon name="check-circle" variant="solid" />
  </>
);
const Wrap = ({ children, extra }: { children: ReactNode; extra: boolean }) => (
  <main>
    {extra ? [<span key="x" />, <section key="y">{children}</section>] : <section>{children}</section>}
  </main>
);

describe('<Icon> hydrating', () => {
  it('matches the server when the trees above differ, then gives each icon masks of its own', async () => {
    const container = document.createElement('div');
    container.innerHTML = renderToString(<Wrap extra>{icons}</Wrap>).replace('<span></span>', '');
    document.body.append(container);
    const problems: unknown[] = [];
    const before = [...container.querySelectorAll('mask')].map((m) => m.id);
    await act(async () => {
      hydrateRoot(container, <Wrap extra={false}>{icons}</Wrap>, {
        onRecoverableError: (e) => problems.push(e),
      });
    });
    const after = [...container.querySelectorAll('mask')].map((m) => m.id);
    const used = [...container.querySelectorAll('g[mask]')].map((g) => g.getAttribute('mask'));
    expect(problems).toEqual([]);
    expect(new Set(before).size).toBe(1); // alike on the server: alike masks, one id
    expect(new Set(after).size).toBe(2); // after hydration: one each
    expect(used).toEqual(after.map((id) => `url(#${id})`));
  });
});
