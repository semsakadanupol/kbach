import { describe, it, expect } from 'vitest';
import { ICON_STROKE, iconParts, type IconNode } from './drawing';
import { iconPlan } from './plan';
import { SOLID_STROKE } from './solidPlan';
import { ANIMATION_DEFAULTS, ICON_ANIMATIONS } from './motion';
import { ICON_MOTION_CSS, motionVars, roleAttrs } from './motionCss';
import { ICON_SOLID } from './meta.generated';
import { ICON_PATHS } from './paths';
import { SOLID_DETAILS, SOLID_SEAMS } from './solidPaths';

const flat = (nodes: IconNode[]): IconNode[] => nodes.flatMap((n) => [n, ...flat(n.children ?? [])]);
const plan = (name: string, o: Partial<Parameters<typeof iconPlan>[1]> = {}) => iconPlan(name, { id: 't', ...o })!;

describe('iconPlan', () => {
  it('draws an outline as its parts, one stroke each, with no masks', () => {
    const nodes = flat(plan('check-circle'));
    expect(nodes.filter((n) => n.tag === 'mask')).toEqual([]);
    expect(nodes.filter((n) => n.role === 'stroke').map((n) => n.attrs.d)).toEqual(iconParts('check-circle')!.map((p) => p.d));
  });

  it('fills a solid icon and cuts its details out with a mask of its own id', () => {
    const nodes = flat(plan('check-circle', { variant: 'solid', id: 'x1' }));
    const mask = nodes.find((n) => n.tag === 'mask')!;
    expect(mask.attrs).toMatchObject({ id: 'x1s', maskUnits: 'userSpaceOnUse' });
    expect(flat([mask]).filter((n) => n.attrs.stroke === '#000').map((n) => n.attrs.d)).toEqual([iconParts('check-circle')![1].d]);
    const group = nodes.find((n) => n.tag === 'g' && n.attrs.mask)!;
    expect(group.attrs.mask).toBe('url(#x1s)');
    expect(group.children!.map((n) => n.role)).toEqual(['fill']);
  });

  it('leaves the mask stroke widths to the icon, unless asked (React Native)', () => {
    const cuts = (o = {}) => flat(plan('check-circle', { variant: 'solid', ...o })).filter((n) => n.attrs.stroke === '#000');
    expect(cuts()[0].attrs['stroke-width']).toBeUndefined();
    expect(cuts({ explicitStroke: true })[0].attrs['stroke-width']).toBe(ICON_STROKE);
  });

  it('runs a divider on through the edge it reaches, and leaves a detail inside it', () => {
    const mask = (name: string) => flat(plan(name, { variant: 'solid' })).find((n) => n.tag === 'mask')!.children!.map((n) => n.attrs.d);
    const [jobs, through] = ICON_SOLID.mail.split('|');
    expect(jobs).toBe('FD');
    expect(through[0]).toBe('1'); // the flap's
    expect(through.match(/M/g)).toHaveLength(2);
    expect(mask('mail')).toEqual(expect.arrayContaining(through.slice(1).split(/(?=M)/)));
    // straight through (a card's stripe), the gap's mouth is rounded: a filled shape, no line
    const [, stripe] = ICON_SOLID['credit-card'].split('|');
    expect(stripe).toMatch(/^1M[\d.]+ [\d.]+L/);
    expect(mask('credit-card').filter((d) => /Q.*z$/.test(String(d)))).toHaveLength(2);
    expect(ICON_SOLID['check-circle']).toBe('FN');
  });

  it('cuts every line and gap in a fill as wide as the outline draws it', () => {
    for (const name of ['credit-card', 'package', 'camera', 'clock']) {
      const cuts = flat(plan(name, { variant: 'solid', explicitStroke: true })).filter((n) => n.attrs.stroke === '#000' && !/h\.01$/.test(String(n.attrs.d)));
      expect(cuts.length, name).toBeGreaterThan(0);
      expect(new Set(cuts.map((n) => n.attrs['stroke-width'])), name).toEqual(new Set([ICON_STROKE]));
    }
  });

  it('draws a part its own way in solid only', () => {
    const has = (variant: 'outline' | 'solid' | 'duotone') => flat(plan('file', { variant })).some((n) => String(n.attrs.d).includes(iconParts('file')![1].d));
    expect([has('outline'), has('solid'), has('duotone')]).toEqual([true, false, true]);
  });

  it('cuts a detail out of a plain body in solid only, and moves it with that body', () => {
    const [part, d] = SOLID_DETAILS.cherry!;
    const cuts = (o: Parameters<typeof plan>[1]) => flat(plan('cherry', o)).filter((n) => n.attrs.d === d);
    expect(cuts({ variant: 'solid' })).toMatchObject([{ role: 'cut', index: part, attrs: { stroke: '#000', fill: 'none' } }]);
    expect(cuts({ variant: 'solid', effect: 'auto' })).toMatchObject([{ index: part }]);
    expect([...cuts({}), ...cuts({ variant: 'duotone' })]).toEqual([]);
    // an icon with nothing else to cut gets its mask for it, and the fill wears it
    const [mask, body] = plan('heart', { variant: 'solid' });
    expect([mask.tag, body.attrs.mask]).toEqual(['mask', 'url(#ts)']);
    // a dot is cut bigger than a line
    expect(flat(plan('moon', { variant: 'solid' })).filter((n) => n.role === 'cut').map((n) => n.attrs['stroke-width'])).toEqual([2.1, 2.1]);
  });

  it('cuts a seam at half the line, in solid only', () => {
    const [part, d] = SOLID_SEAMS.filter!;
    const cuts = (variant: 'outline' | 'solid' | 'duotone') => flat(plan('filter', { variant })).filter((n) => n.attrs.d === d);
    expect(cuts('solid')).toMatchObject([{ role: 'cut', index: part, attrs: { stroke: '#000', 'stroke-width': ICON_STROKE / 2 } }]);
    expect([...cuts('outline'), ...cuts('duotone')]).toEqual([]);
  });

  it('leaves a window clear and draws its line: a page in a printer', () => {
    const nodes = flat(plan('printer', { variant: 'solid' }));
    const page = iconParts('printer')![2].d;
    expect(nodes.filter((n) => n.attrs.d === page && n.role === 'cut')).toMatchObject([{ attrs: { fill: '#000', stroke: 'none' } }, { attrs: { fill: 'none', stroke: '#fff' } }]);
    expect(nodes.find((n) => n.attrs.d === page && n.role !== 'cut')!.role).toBe('stroke');
  });

  it('draws a line beside a fill bolder than the outline, and an icon of nothing but lines bolder still', () => {
    const beside = flat(plan('bell', { variant: 'solid' })).filter((n) => n.attrs['stroke-width']);
    expect(beside.map((n) => n.attrs['stroke-width'])).toEqual([2]);
    expect(SOLID_STROKE).toBeGreaterThan(2);
    for (const name of ['arrow-left', 'search', 'list']) {
      const solid = plan(name, { variant: 'solid' });
      expect(solid, name).toMatchObject([{ tag: 'g', attrs: { 'stroke-width': SOLID_STROKE } }]);
      expect(solid[0].children!.map((n) => n.attrs.d), name).toEqual(iconParts(name)!.map((p) => p.d));
    }
    expect(plan('arrow-left').some((n) => n.attrs['stroke-width'])).toBe(false);
  });

  it('clears a gap around a separate part in every look, then draws it on top', () => {
    for (const variant of ['outline', 'solid', 'duotone'] as const) {
      const nodes = plan('bell-off', { variant });
      const slash = iconParts('bell-off')!.find((p) => p.kind === 's')!.d;
      const gap = flat(flat(nodes).filter((n) => n.tag === 'mask')).find((n) => n.attrs.d === slash)!;
      expect(gap.attrs, variant).toMatchObject({ stroke: '#000', 'stroke-width': variant === 'solid' ? 5 : ICON_STROKE * 2.25 });
      expect(flat(nodes).at(-1), variant).toMatchObject({ attrs: { d: slash }, role: 'stroke' });
    }
  });

  it('tints a duotone icon under its lines, holes left clear, in the tone when given', () => {
    const [group] = plan('settings', { variant: 'duotone' });
    const tone = group.children![0];
    expect(tone).toMatchObject({ role: 'tone', attrs: { 'fill-rule': 'evenodd', fill: 'currentColor', 'fill-opacity': 0.2 } });
    expect(tone.attrs.d).toBe(ICON_PATHS.settings);
    expect(plan('settings', { variant: 'duotone', tone: '#fa0' })[0].children![0].attrs).toMatchObject({ fill: '#fa0', 'fill-opacity': 1 });
  });

  it('adds stars for sparkle and a growing copy for ping', () => {
    const stars = flat(plan('gem', { effect: 'sparkle', tone: 'gold' })).filter((n) => n.role === 'star');
    expect(stars.map((n) => n.index)).toEqual([0, 1, 2]);
    expect(plan('gem', { effect: 'sparkle', tone: 'gold' }).at(-1)!.attrs.fill).toBe('gold');
    const ping = plan('bell', { effect: 'ping' })[0];
    expect(ping.role).toBe('ping');
    expect(ping.children!.map((n) => n.attrs.d)).toEqual(iconParts('bell')!.map((p) => p.d));
  });

  it('has nothing for a name the set lacks', () => {
    expect(iconPlan('nope', { id: 't' })).toBeUndefined();
  });
});

describe('motion', () => {
  it('has keyframes and a rule for every animation, reading the variables', () => {
    // auto's are each icon's own: own.test.ts
    for (const name of ICON_ANIMATIONS.filter((a) => a !== 'auto')) {
      expect(ICON_MOTION_CSS, name).toContain(`[data-kb-animate=${name}]`);
      expect(ICON_MOTION_CSS, name).toContain(`var(--kb-icon-duration,${ANIMATION_DEFAULTS[name].duration}ms)`);
    }
    expect(ICON_MOTION_CSS).toContain('var(--kb-icon-repeat,1)'); // draw and pop play once
    expect(ICON_MOTION_CSS).toContain('var(--kb-icon-repeat,infinite)');
  });

  it('holds still until a trigger fires, and for readers who ask for less motion', () => {
    expect(ICON_MOTION_CSS).toContain('[data-kb-trigger=hover]:not(:hover)');
    // Expo Web puts a className on the page as data-kb, so a group is that word too
    expect(ICON_MOTION_CSS).toContain(':where(.group,[data-kb~=group]):not(:hover):not(:focus-within) [data-kb-trigger=group-hover]');
    // a click leaves the focus on the button, and that alone must not keep it playing
    expect(ICON_MOTION_CSS).toContain(':not(:focus-visible):not(:has(:focus-visible)) [data-kb-trigger=group-hover]');
    expect(ICON_MOTION_CSS).toContain('[data-kb-trigger=in-view]:not([data-kb-seen])');
    expect(ICON_MOTION_CSS).toContain('@media (prefers-reduced-motion:reduce)');
  });

  it('turns options into variables', () => {
    expect(motionVars({ repeat: true, duration: 500, delay: 100 })).toEqual({ '--kb-icon-repeat': 'infinite', '--kb-icon-duration': '500ms', '--kb-icon-delay': '100ms' });
    expect(motionVars({ repeat: false })).toEqual({ '--kb-icon-repeat': '1' });
    expect(motionVars({ repeat: 3 })).toEqual({ '--kb-icon-repeat': '3' });
    expect(motionVars({})).toEqual({});
  });

  it('marks the parts to animate only when the icon animates: where draw starts each line, and a class for each part in auto', () => {
    const stroke: IconNode = { tag: 'path', attrs: { d: 'M0 0' }, role: 'stroke', index: 2 };
    expect(roleAttrs(stroke, undefined, 3)).toEqual({});
    expect(roleAttrs(stroke, 'draw', 3)).toEqual({ class: 'kb-p', style: { '--kb-from': '1.84px' }, pathLength: 1 });
    expect(roleAttrs({ ...stroke, index: 0 }, 'draw', 3).style).toEqual({ '--kb-from': '1.04px' });
    expect(roleAttrs(stroke, 'spin', 3)).toEqual({});
    expect(roleAttrs(stroke, 'auto', 3)).toEqual({ class: 'kb-i2', pathLength: 1 });
    expect(roleAttrs({ ...stroke, role: 'cut' }, 'auto', 3).class).toBe('kb-i2'); // a cut moves with its part
  });

  it("moves the color of draw and fill by numbers on the svg, never by its groups' own transforms", () => {
    // Chromium rounds two animated groups apart at a display scale of 125%, and the icon shakes
    const frames = [...ICON_MOTION_CSS.matchAll(/@keyframes kb-icon-(?:rise|tide-full|tide-empty|flow)(?:-\d)?\{(.*?)\}\}/g)];
    expect(frames).toHaveLength(16); // three for each number of steps, and the waves
    for (const [css] of frames) expect(css).not.toContain('transform');
    expect(ICON_MOTION_CSS).not.toMatch(/\.kb-(?:un)?water\{[^}]*animation:/);
    expect(ICON_MOTION_CSS).toContain('@property --kb-level{syntax:"<number>";inherits:true;initial-value:0}');
  });
});
