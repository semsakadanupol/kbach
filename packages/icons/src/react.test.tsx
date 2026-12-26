import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Icon, ICON_PATHS } from './react';

describe('<Icon>', () => {
  it('draws the path in a 1em, currentColor svg that classes can size and color', () => {
    const html = renderToStaticMarkup(<Icon name="home" className="size-5 text-ink" />);
    expect(html).toContain('viewBox="0 0 24 24"');
    expect(html).toContain('width="1em"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('class="size-5 text-ink"');
    expect(html).toContain('<path d="' + ICON_PATHS.home.split(/(?=M)/)[0] + '"');
    // inside HTML an <svg> is SVG already: no namespace URL to puzzle over
    expect(html).not.toContain('xmlns');
  });

  it('draws each part as its own path', () => {
    const html = renderToStaticMarkup(<Icon name="bell" />);
    expect([...html.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]).join('')).toBe(ICON_PATHS.bell);
  });

  it('is hidden from screen readers unless it has a title', () => {
    expect(renderToStaticMarkup(<Icon name="bell" />)).toContain('aria-hidden="true"');
    const named = renderToStaticMarkup(<Icon name="bell" title="Notifications" />);
    expect(named).toContain('role="img"');
    expect(named).toContain('<title>Notifications</title>');
    expect(named).not.toContain('aria-hidden');
  });

  it('passes other props on, and keeps the one line width whatever it is given', () => {
    const html = renderToStaticMarkup(<Icon name="check" data-x="1" width={20} {...{ strokeWidth: 3 }} />);
    expect(html).toContain('stroke-width="1.5"');
    expect(html).toContain('data-x="1"');
    expect(html).toContain('width="20"');
  });

  it('names its masks on the server from what it draws, not from where it sits in the tree', () => {
    const ids = (html: string) => [...html.matchAll(/<mask id="([^"]+)"/g)].map((m) => m[1]);
    const alone = ids(renderToStaticMarkup(<Icon name="check-circle" variant="solid" />));
    // useId would differ here: the icon sits elsewhere in the tree
    const deeper = ids(renderToStaticMarkup(<div><b /><span><i />{[<Icon key="a" name="check-circle" variant="solid" />]}</span></div>));
    const other = ids(renderToStaticMarkup(<Icon name="bell-off" variant="solid" />));
    expect(alone.length).toBe(1);
    expect(deeper).toEqual(alone);
    expect(other[0]).not.toBe(alone[0]);
    expect(alone.every((id) => /^[a-zA-Z0-9]+$/.test(id))).toBe(true); // safe inside url(#…)
    expect(renderToStaticMarkup(<Icon name="check-circle" variant="solid" />)).toContain(`mask="url(#${alone[0]})"`);
  });

  it('animates by props: a data attribute for the CSS, and the options as variables', () => {
    const html = renderToStaticMarkup(<Icon name="bell" animate="wiggle" trigger="group-hover" repeat={false} duration={900} />);
    expect(html).toContain('data-kb-animate="wiggle"');
    expect(html).toContain('data-kb-trigger="group-hover"');
    expect(html).toContain('--kb-icon-repeat:1');
    expect(html).toContain('--kb-icon-duration:900ms');
  });

  it('marks draw\'s lines with pathLength and their place; a still icon gets none of it', () => {
    const html = renderToStaticMarkup(<Icon name="bell" animate="draw" />);
    expect(html.match(/pathLength="1"/g)?.length).toBe(2);
    expect(html).toContain('--kb-from:1.84px');
    expect(renderToStaticMarkup(<Icon name="bell" />)).not.toMatch(/pathLength|kb-p|data-kb/);
  });

  it('waits for in-view before it plays (the server never sees it)', () => {
    const html = renderToStaticMarkup(<Icon name="bell" animate="draw" trigger="in-view" />);
    expect(html).toContain('data-kb-trigger="in-view"');
    expect(html).not.toContain('data-kb-seen');
  });

  it('draws nothing for a name it does not have', () => {
    expect(renderToStaticMarkup(<Icon name={'nope' as never} />)).toBe('');
  });
});
