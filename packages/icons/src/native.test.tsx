import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ICON_PATHS } from './paths';

// react-native-svg, standing in: each component records what the icon gives it.
type Props = Record<string, unknown> & { children?: ReactNode };
const drawn: { svg: Props[]; paths: Props[]; masks: Props[]; groups: Props[]; clips: Props[] } = { svg: [], paths: [], masks: [], groups: [], clips: [] };
const record = (list: keyof typeof drawn, tag: string) => (props: Props) => {
  drawn[list].push(props);
  return createElement(tag, null, props.children);
};
vi.mock('react-native-svg', () => ({
  default: record('svg', 'svg'),
  Path: record('paths', 'path'),
  G: record('groups', 'g'),
  Mask: record('masks', 'mask'),
  ClipPath: record('clips', 'clipPath'),
  Rect: () => null,
  Defs: (props: Props) => createElement('defs', null, props.children),
}));

// react-native, standing in: Animated records the views it is given.
const animated: { views: Props[] } = { views: [] };
vi.mock('react-native', () => {
  class Value {
    constructor(public v: number) {}
    setValue(v: number) {
      this.v = v;
    }
    interpolate(config: unknown) {
      return { interpolate: config };
    }
  }
  const run = () => ({ start: () => {}, stop: () => {} });
  return {
    Animated: {
      Value,
      View: (props: Props) => {
        animated.views.push(props);
        return createElement('div', null, props.children);
      },
      timing: run,
      loop: run,
      sequence: run,
      delay: run,
      add: () => new Value(0),
      modulo: () => new Value(0),
      createAnimatedComponent: (C: unknown) => C,
    },
    Easing: { linear: (u: number) => u, bezier: () => (u: number) => u },
    AccessibilityInfo: { isReduceMotionEnabled: () => Promise.resolve(false), addEventListener: () => ({ remove() {} }) },
    Platform: { OS: 'ios' },
    View: (props: Props) => createElement('div', null, props.children),
  };
});

const { Icon } = await import('./native');
const web = await import('./native.web');

beforeEach(() => {
  drawn.svg = [];
  drawn.paths = [];
  drawn.masks = [];
  drawn.groups = [];
  drawn.clips = [];
  animated.views = [];
});

describe('<Icon> on a phone', () => {
  it('takes its size and color from the style Kbach makes of className, and keeps the rest for its box', () => {
    renderToStaticMarkup(<Icon name="home" style={[{ width: 20, height: 20 }, { color: '#123456', marginTop: 4 }]} />);
    expect(drawn.paths.map((p) => p.d)).toEqual(ICON_PATHS.home.split(/(?=M)/));
    expect(drawn.svg[0]).toMatchObject({ width: 20, height: 20, stroke: '#123456', color: '#123456', strokeWidth: 1.5, viewBox: '0 0 24 24' });
    expect(drawn.svg[0].style).toEqual({ marginTop: 4 });
  });

  it('is 24 and black with no style, and size and color props win over the style', () => {
    renderToStaticMarkup(<Icon name="bell" />);
    expect(drawn.svg[0]).toMatchObject({ width: 24, height: 24, stroke: '#000' });
    renderToStaticMarkup(<Icon name="bell" size={32} color="red" style={{ width: 10, color: 'blue' }} />);
    expect(drawn.svg[1]).toMatchObject({ width: 32, height: 32, stroke: 'red' });
  });

  it('says its title to screen readers, and is skipped without one', () => {
    renderToStaticMarkup(<Icon name="bell" title="Notifications" />);
    renderToStaticMarkup(<Icon name="bell" />);
    expect(drawn.svg[0]).toMatchObject({ accessible: true, accessibilityLabel: 'Notifications', accessibilityRole: 'image' });
    expect(drawn.svg[1]).toMatchObject({ accessible: false });
  });

  it('is open unless fill is given', () => {
    renderToStaticMarkup(<Icon name="heart" />);
    renderToStaticMarkup(<Icon name="heart" fill="#e11" />);
    expect(drawn.svg.map((p) => p.fill)).toEqual(['none', '#e11']);
  });

  it('draws solid with a mask, its paths given the stroke width (masks inherit none there)', () => {
    renderToStaticMarkup(<Icon name="check-circle" variant="solid" />);
    expect(drawn.masks.length).toBe(1);
    const cut = drawn.paths.find((p) => p.stroke === '#000')!;
    expect(cut.strokeWidth).toBe(1.5); // ICON_STROKE
    expect(drawn.groups.find((g) => g.mask)!.mask).toBe(`url(#${drawn.masks[0].id})`);
    expect(drawn.paths.some((p) => p.fill === 'currentColor')).toBe(true);
  });

  it('animates in a view, its box style moved there; draw dashes each line', () => {
    renderToStaticMarkup(<Icon name="bell" animate="spin" style={{ marginTop: 4 }} />);
    expect(animated.views[0].style).toEqual([{ width: 24, height: 24 }, { transform: [{ rotate: expect.anything() }] }]);
    expect(drawn.svg[0].style).toBeUndefined();
    renderToStaticMarkup(<Icon name="bell" animate="draw" />);
    const dashed = drawn.paths.filter((p) => p.strokeDasharray);
    expect(dashed.length).toBe(2);
    expect(dashed[0].strokeDashoffset).toBeDefined();
  });

  it('draws a solid icon as its outline first, then water: two looks clipped by waves that groups carry', () => {
    renderToStaticMarkup(<Icon name="check-circle" variant="solid" animate="draw" />);
    expect(drawn.clips.length).toBe(3);
    const clipped = drawn.groups.filter((g) => g.clipPath);
    expect(clipped.map((g) => g.clipPath).sort()).toEqual(drawn.clips.map((c) => `url(#${c.id})`).sort());
    expect(clipped.every((g) => (g.transform as { interpolate?: unknown })?.interpolate)).toBe(true);
    // the outline's two lines run; the solid under the water does not
    expect(drawn.paths.filter((p) => p.strokeDasharray).length).toBe(2);
  });

  it("plays an icon's own motion part by part, its cuts moving with their part", () => {
    renderToStaticMarkup(<Icon name="clock" variant="solid" animate="auto" />);
    const moving = drawn.paths.filter((p) => p.transform);
    expect(moving.length).toBe(2); // the two hands, cut out of the face
    expect(moving[0].stroke).toBe('#000');
    const { outputRange, inputRange } = (moving[0].transform as { interpolate: { outputRange: string[]; inputRange: number[] } }).interpolate;
    expect(outputRange.length).toBe(inputRange.length);
    expect(outputRange.every((m) => /^matrix\((-?[\d.]+ ){5}-?[\d.]+\)$/.test(m))).toBe(true);
  });

  it('draws the icon itself while nothing changes with morph on', () => {
    renderToStaticMarkup(<Icon name="sun" morph />);
    expect(drawn.paths.map((p) => p.d)).toEqual(ICON_PATHS.sun.split(/(?=M)/));
  });

  it('runs transforms on the native driver on a phone, but not draw, and nothing on it on the web', async () => {
    const { usesNativeDriver } = await import('./nativeTypes');
    expect(usesNativeDriver('ios', 'beat')).toBe(true);
    expect(usesNativeDriver('android', 'spin')).toBe(true);
    expect(usesNativeDriver('ios', 'draw')).toBe(false);
    // react-native-web has no native driver, and its fallback plays a loop once
    expect(usesNativeDriver('web', 'beat')).toBe(false);
  });

  it('does not animate for hover triggers, which a touch screen never fires', () => {
    renderToStaticMarkup(<Icon name="bell" animate="wiggle" trigger="hover" />);
    expect(animated.views).toEqual([]);
    expect(drawn.svg[0].style).toEqual({});
  });

  it('puts stars around it for sparkle, and a copy for ping', () => {
    renderToStaticMarkup(<Icon name="gem" animate="sparkle" tone="gold" />);
    expect(drawn.paths.filter((p) => p.fill === 'gold').length).toBe(3);
    drawn.svg = [];
    renderToStaticMarkup(<Icon name="bell" animate="ping" />);
    expect(drawn.svg.length).toBe(2);
  });

  it('draws nothing for a name it does not have', () => {
    expect(renderToStaticMarkup(<Icon name={'nope' as never} />)).toBe('');
    expect(drawn.svg).toEqual([]);
  });
});

describe('<Icon> on Expo Web', () => {
  it('is a plain svg carrying the dataSet Kbach gives it, so its classes are CSS', () => {
    const html = renderToStaticMarkup(<web.Icon name="check" className="size-5 text-ink" dataSet={{ kb: 'size-5 text-ink' }} />);
    expect(html).toContain('data-kb="size-5 text-ink"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('width="24"');
    expect(html).toContain('<path d="' + ICON_PATHS.check + '"');
    expect(drawn.svg).toEqual([]); // no react-native-svg on the web
  });

  it('makes a color prop the svg\'s CSS color, so solid fills follow it', () => {
    const html = renderToStaticMarkup(<web.Icon name="heart" color="#e11" variant="solid" />);
    expect(html).toContain('style="color:#e11"');
    expect(html).toContain('fill="currentColor"');
  });

  it('animates with the same CSS as React', () => {
    expect(renderToStaticMarkup(<web.Icon name="bell" animate="beat" />)).toContain('data-kb-animate="beat"');
  });

  it('has a title for screen readers, or hides itself', () => {
    expect(renderToStaticMarkup(<web.Icon name="check" title="Done" />)).toContain('aria-label="Done"');
    expect(renderToStaticMarkup(<web.Icon name="check" />)).toContain('aria-hidden="true"');
  });
});
