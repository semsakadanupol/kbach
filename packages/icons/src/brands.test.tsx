// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import * as simpleIcons from 'simple-icons';
import { BRAND_ART, BRAND_HEX, BRAND_LIST } from './brandList';
import { BRAND_DRAWN } from './brandDrawn';
import { brandFiles, fitPath, type LogoSet, type SimpleIcon } from './brandSource';
import { BRAND_ICONS, BRAND_VARIANTS, brandGroups, brandNames, brandPlan, brandSvg, hasBrandArt, isMonochrome, luminance, parseSvg, type BrandNode } from './brands';
import { BrandIcon } from './brandsReact';
import { parsePath, sample } from './geometry';
import { defineBrandElement, BRAND_ELEMENT_CSS } from './brandsElement';
import { registerBrandElement } from './brandElementBase';
import { brandsScriptUrl } from './loadBrands';

// react-native-svg, standing in: each component records what the logo gives it
type Props = Record<string, unknown> & { children?: ReactNode };
const drawn: { svg: Props[]; paths: Props[]; rects: Props[]; stops: Props[]; parts: string[] } = { svg: [], paths: [], rects: [], parts: [], stops: [] };
const group = (tag: string) => (p: Props) => (drawn.parts.push(tag), createElement('g', null, p.children));
// no Filter: as an older react-native-svg, which has none
vi.mock('react-native-svg', () => ({
  default: (p: Props) => (drawn.svg.push(p), createElement('svg', null, p.children)),
  Path: (p: Props) => (drawn.paths.push(p), null),
  Rect: (p: Props) => (drawn.rects.push(p), null),
  G: group('G'),
  Defs: group('Defs'),
  LinearGradient: group('LinearGradient'),
  RadialGradient: group('RadialGradient'),
  Stop: (p: Props) => (drawn.parts.push('Stop'), drawn.stops.push(p), null),
  Circle: group('Circle'),
  Ellipse: group('Ellipse'),
  Mask: group('Mask'),
  Use: group('Use'),
}));
const native = await import('./brandsNative');
const nativeWeb = await import('./brandsNative.web');

const root = join(__dirname, '..');
const require = createRequire(import.meta.url);
const flat = (nodes: BrandNode[]): BrandNode[] => nodes.flatMap((n) => [n, ...flat(n.children ?? [])]);

describe('the brand logos', () => {
  it('are what `npm run brands` makes of the list and simple-icons now (run it after a change)', () => {
    const version = JSON.parse(readFileSync(join(dirname(require.resolve('simple-icons')), 'package.json'), 'utf8')).version;
    const { generated, notice } = brandFiles(BRAND_LIST, Object.values(simpleIcons) as SimpleIcon[], version, {
      logos: require('@iconify-json/logos/icons.json') as LogoSet,
      version: require('@iconify-json/logos/package.json').version,
      art: BRAND_ART,
      drawn: BRAND_DRAWN,
      hex: BRAND_HEX,
    });
    expect(readFileSync(join(__dirname, 'brands.generated.ts'), 'utf8')).toBe(generated);
    expect(readFileSync(join(root, 'BRANDS.md'), 'utf8')).toBe(notice);
  });

  it('has more than 340, in kebab case, each in exactly one group, with a title, color and path', () => {
    expect(brandNames.length).toBeGreaterThanOrEqual(340);
    expect(new Set(brandNames).size).toBe(brandNames.length);
    expect(Object.keys(BRAND_ICONS).sort()).toEqual([...brandNames].sort());
    for (const name of brandNames) {
      expect(name).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
      const b = BRAND_ICONS[name];
      expect(b.title.length, name).toBeGreaterThan(0);
      expect(b.hex, name).toMatch(/^[0-9A-F]{6}$/);
      expect(b.path, name).toMatch(/^[Mm]/);
    }
    expect(brandGroups.map((g) => g.name)).toContain('Social');
  });

  it('never has a brand that asked for its logo to be taken down', () => {
    for (const name of ['linkedin', 'microsoft', 'amazon', 'slack', 'adobe', 'canva', 'openai', 'xbox', 'nintendo', 'windows', 'aws', 'oracle', 'java', 'twilio', 'disney', 'marvel', 'bp', 'yahoo', 'mattel']) {
      expect(brandNames).not.toContain(name);
    }
  });

  it('takes a brand Simple Icons lacks from the other set, fitted to the 24 box, its shape unchanged', () => {
    // absolute, relative, one-axis, an arc with its flags run together, and a relative first m
    expect(fitPath('m10 20h10V40l5-5a4 6 30 0110 2z', 0.5, 1, 2)).toBe('m6 12h5V22l2.5 -2.5a2 3 30 0 1 5 1z');
    expect(BRAND_ICONS.grok).toMatchObject({ title: 'Grok', hex: '000000' });
    expect(brandPlan('grok', 'brand')![0]!.attrs.fill).toBe('currentColor');
    expect(readFileSync(join(root, 'BRANDS.md'), 'utf8')).toMatch(/\| `grok` .*gilbarbara\/logos.*x\.ai\/legal\/brand-guidelines/);
  });

  it("has Cambodia's banks and payment services, in their own colors and inside the box", () => {
    const names = brandGroups.find((g) => g.name === 'Banks and payments in Cambodia')!.brands;
    expect(names).toEqual(expect.arrayContaining(['aba-bank', 'acleda-bank', 'wing-bank', 'bakong', 'khqr', 'canadia-bank', 'truemoney']));
    for (const name of names) {
      const { path, art = '' } = BRAND_ICONS[name];
      for (const d of [path, ...[...art.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]!)]) {
        const points = parsePath(d).flatMap((sub) => sample(sub));
        expect(Math.min(...points.flat()), name).toBeGreaterThan(-0.15);
        expect(Math.max(...points.flat()), name).toBeLessThan(24.15);
      }
    }
    expect(flat(brandPlan('aba-bank', 'brand')!).map((n) => n.attrs.fill)).toEqual(['#005a83', '#ff0012']);
    expect(readFileSync(join(root, 'BRANDS.md'), 'utf8')).toContain("owners gave no license");
  });

  it('gives no brand a white badge, lost on a light page', () => {
    expect(brandNames.filter((n) => !BRAND_ICONS[n].badge && luminance(BRAND_ICONS[n].hex) > 0.95)).toEqual([]);
  });

  it('credits the logos a CC BY license asks credit for, and the full-color ones, in BRANDS.md', () => {
    const notice = readFileSync(join(root, 'BRANDS.md'), 'utf8');
    expect(notice).toContain('trademark of its owner');
    expect(notice).toContain('The Android robot is reproduced or modified from work created and shared by Google');
    expect(notice).toContain('gilbarbara/logos');
  });

  it('has a full-color logo for the brands whose logo has more than one color', () => {
    for (const name of ['google', 'instagram', 'chrome', 'figma', 'gmail', 'google-drive', 'mastercard', 'whatsapp', 'telegram', 'firefox', 'safari'] as const) {
      expect(hasBrandArt(name), name).toBe(true);
    }
    expect(hasBrandArt('discord')).toBe(false);
  });

  // each one: what a gradient points to is in the same logo, its ids are its own, its tags are
  // ones react-native-svg draws, and it closes every tag it opens
  it.each(brandNames.filter((n) => BRAND_ICONS[n].art || BRAND_ICONS[n].badge))('%s draws in full color, its ids its own', (name) => {
    for (const text of [BRAND_ICONS[name].art, BRAND_ICONS[name].badge].filter((t): t is string => !!t)) {
      const nodes = flat(parseSvg(text));
      expect(nodes.length).toBe(text.match(/<[a-zA-Z]/g)!.length);
      expect(text.match(/<\/[a-zA-Z]+>/g)?.length ?? 0).toBe((text.match(/<[a-zA-Z][^>]*[^/]>/g) ?? []).length);
      const ids = nodes.map((n) => n.attrs.id).filter(Boolean) as string[];
      for (const id of ids) expect(id).toMatch(new RegExp(`^kb-${name}-\\d+$`));
      for (const [, ref] of text.matchAll(/(?:url\(#|href="#)([^)"]+)/g)) expect(ids, `${name} → ${ref}`).toContain(ref);
      const tags = 'g path rect circle ellipse polygon defs linearGradient radialGradient stop mask clipPath use filter feFlood feBlend feGaussianBlur feOffset feColorMatrix feMerge feMergeNode'.split(' ');
      for (const n of nodes) expect(tags, `${name}: <${n.tag}>`).toContain(n.tag);
      expect(text).not.toMatch(/\sstyle=|xlink:/);
    }
  });
});

describe('brandPlan', () => {
  it('draws mono in the text color, and brand in its own', () => {
    expect(brandPlan('youtube', 'mono')).toEqual([{ tag: 'path', attrs: { d: BRAND_ICONS.youtube.path, fill: 'currentColor' } }]);
    expect(brandPlan('discord', 'brand')).toEqual([{ tag: 'path', attrs: { d: BRAND_ICONS.discord.path, fill: '#5865F2' } }]);
  });

  it("draws brand as the brand's full-color logo where there is one, fitted to the box", () => {
    const google = flat(brandPlan('google', 'brand')!);
    expect(google[0]).toMatchObject({ tag: 'g', attrs: { fill: '#000' } });
    expect(String(google[0]!.attrs.transform)).toMatch(/^translate\([\d.]+ 0\) scale\(0\.0916\)$/);
    expect(google.map((n) => n.attrs.fill).filter((f) => f !== '#000')).toEqual(['#4285f4', '#34a853', '#fbbc05', '#eb4335']);
    // the white inside YouTube's play button is drawn, not a hole
    expect(flat(brandPlan('youtube', 'brand')!).map((n) => n.attrs.fill)).toContain('#fff');
  });

  it('draws the colors the brand has now, and an ink logo in the text color', () => {
    const fills = (name: string) => flat(brandPlan(name, 'brand')!).map((n) => n.attrs.fill);
    expect(fills('facebook')).toContain('#0866ff');
    expect(fills('facebook')).not.toContain('#1877f2');
    expect(fills('twitch')).toContain('#9146ff');
    expect(fills('tiktok')).toEqual(expect.arrayContaining(['currentColor', '#ff004f', '#00f2ea']));
    expect(fills('medium')[0]).toBe('currentColor');
  });

  it('draws Instagram in its gradient, and its badge on it', () => {
    const logo = flat(brandPlan('instagram', 'brand')!);
    expect(logo.filter((n) => n.tag === 'radialGradient').map((n) => n.attrs.id)).toEqual(['kb-instagram-0', 'kb-instagram-1']);
    expect(logo.filter((n) => n.tag === 'path').map((n) => n.attrs.fill)).toEqual(['url(#kb-instagram-0)', 'url(#kb-instagram-1)']);
    const badge = brandPlan('instagram', 'badge')!;
    expect(flat(badge).filter((n) => n.tag === 'rect').map((n) => n.attrs.fill)).toEqual(['url(#kb-instagram-2)', 'url(#kb-instagram-3)']);
    expect(badge.at(-1)!.children![0]!.attrs.fill).toBe('#fff');
  });

  it('gives the gradients ids of its own when asked', () => {
    const text = brandSvg('instagram', 'brand', { id: 'hero' })!;
    expect(text).toContain('id="hero-0"');
    expect(text).toContain('url(#hero-1)');
    expect(text).not.toContain('kb-instagram');
  });

  it("keeps a black or gray logo in the text color for brand, so it shows on a dark screen", () => {
    for (const name of ['x', 'github', 'apple', 'threads', 'anthropic'] as const) {
      expect(isMonochrome(BRAND_ICONS[name].hex), name).toBe(true);
      expect(brandPlan(name, 'brand')![0]!.attrs.fill, name).toBe('currentColor');
    }
    // Notion's full-color logo is a white tile with its black N on it: that keeps its black
    expect(isMonochrome(BRAND_ICONS.notion.hex)).toBe(true);
    expect(flat(brandPlan('notion', 'brand')!).map((n) => n.attrs.fill)).toEqual(expect.arrayContaining(['#000', '#fff']));
    expect(isMonochrome(BRAND_ICONS.visa.hex)).toBe(false); // dark, but blue
  });

  it('puts badge on a rounded square of its color, the logo white, or black on a light color', () => {
    const [square, logo] = brandPlan('youtube', 'badge')!;
    expect(square).toMatchObject({ tag: 'rect', attrs: { width: 24, height: 24, fill: '#FF0000' } });
    expect(logo!.children![0]!.attrs.fill).toBe('#fff');
    expect(brandPlan('snapchat', 'badge')![1]!.children![0]!.attrs.fill).toBe('#000');
    expect(luminance('FFFFFF')).toBeCloseTo(1);
    expect(luminance('000000')).toBe(0);
  });

  it('has nothing for a name it lacks', () => {
    expect(brandPlan('myspace')).toBeUndefined();
    expect(BRAND_VARIANTS).toEqual(['mono', 'brand', 'badge']);
  });
});

describe('<BrandIcon> in React', () => {
  it('is a 1em svg in the text color, hidden from screen readers without a title', () => {
    const html = renderToStaticMarkup(<BrandIcon name="github" className="size-5" />);
    expect(html).toContain('width="1em"');
    expect(html).toContain('fill="currentColor"');
    expect(html).toContain('class="size-5"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('xmlns');
  });

  it('says its title, and draws each look', () => {
    const html = renderToStaticMarkup(<BrandIcon name="youtube" variant="badge" title="Our YouTube channel" />);
    expect(html).toContain('role="img"');
    expect(html).toContain('<title>Our YouTube channel</title>');
    expect(html).toContain('<rect width="24" height="24" rx="5.5" fill="#FF0000"');
    expect(renderToStaticMarkup(<BrandIcon name={'nope' as 'x'} />)).toBe('');
  });

  it('draws a full-color logo, with SVG spellings and ids from its id', () => {
    const html = renderToStaticMarkup(<BrandIcon name="instagram" variant="brand" id="ig" />);
    expect(html).toContain('<svg viewBox="0 0 24 24"');
    expect(html).toContain('id="ig"');
    expect(html).toContain('<radialGradient id="ig-0" cx="6.4"');
    expect(html).toContain('stop-color="#fd5"');
    expect(html).toContain('fill="url(#ig-1)"');
  });
});

describe('the one CDN script', () => {
  it('finds the logos beside itself, in the same version', () => {
    for (const [from, to] of [
      ['https://cdn.jsdelivr.net/npm/kbach-icons', 'https://cdn.jsdelivr.net/npm/kbach-icons/dist/kb-brands.js'],
      ['https://cdn.jsdelivr.net/npm/kbach-icons@beta', 'https://cdn.jsdelivr.net/npm/kbach-icons@beta/dist/kb-brands.js'],
      ['https://cdn.jsdelivr.net/npm/kbach-icons@0.0.1/', 'https://cdn.jsdelivr.net/npm/kbach-icons@0.0.1/dist/kb-brands.js'],
      ['https://cdn.jsdelivr.net/npm/kbach-icons/dist/kb-icons.min.js', 'https://cdn.jsdelivr.net/npm/kbach-icons/dist/kb-brands.js'],
      ['https://my.shop/js/kb-icons.js?v=2', 'https://my.shop/js/kb-brands.js?v=2'],
    ]) {
      expect(brandsScriptUrl(from)).toBe(to);
    }
  });

  it('asks for the logos once, at the first <kb-brand>, then draws the ones that wait', () => {
    // (a page of its own: an element's name is taken once in each)
    const frame = document.body.appendChild(document.createElement('iframe'));
    const win = frame.contentWindow as Window & typeof globalThis;
    const needed = vi.fn();
    registerBrandElement(win, undefined, needed);
    expect(needed).not.toHaveBeenCalled();
    win.document.body.innerHTML = '<kb-brand name="github" label="GitHub"></kb-brand><kb-brand name="x"></kb-brand>';
    expect(needed).toHaveBeenCalledTimes(1);
    const [github, x] = [...win.document.querySelectorAll('kb-brand')];
    expect(github.getAttribute('aria-label')).toBe('GitHub'); // (its name doesn't wait)
    x.remove();
    defineBrandElement(win); // what kb-brands.js does
    expect(github.querySelector('path')).not.toBeNull();
    expect(x.querySelector('path')).toBeNull();
    win.document.body.append(x);
    expect(x.querySelector('path')).not.toBeNull();
  });
});

describe('<kb-brand>', () => {
  beforeAll(() => defineBrandElement(window));

  it('draws the named logo in the look asked for, and redraws when it changes', () => {
    document.body.innerHTML = '<kb-brand name="discord" class="size-6"></kb-brand>';
    const el = document.querySelector('kb-brand')!;
    expect(el.querySelector('path')!.getAttribute('d')).toBe(BRAND_ICONS.discord.path);
    expect(el.querySelector('path')!.getAttribute('fill')).toBe('currentColor');
    el.setAttribute('variant', 'brand');
    expect(el.querySelector('path')!.getAttribute('fill')).toBe('#5865F2');
    el.setAttribute('name', 'nope');
    expect(el.children.length).toBe(0);
  });

  it("gives each one's gradients ids of their own", () => {
    document.body.innerHTML = '<kb-brand name="instagram" variant="brand"></kb-brand><kb-brand name="instagram" variant="brand"></kb-brand>';
    const [a, b] = [...document.querySelectorAll('kb-brand')].map((el) => el.querySelector('radialGradient')!.id);
    expect(a).toMatch(/^kb-brand\d+-0$/);
    expect(b).not.toBe(a);
    expect(document.querySelectorAll(`[fill="url(#${a})"]`).length).toBe(1);
  });

  it('is hidden from screen readers unless it has a label, and adds its style once', () => {
    document.body.innerHTML = '<kb-brand name="x"></kb-brand><kb-brand name="x" label="Follow us on X"></kb-brand>';
    const [plain, named] = [...document.querySelectorAll('kb-brand')];
    expect(plain!.getAttribute('aria-hidden')).toBe('true');
    expect(named!.getAttribute('role')).toBe('img');
    expect(named!.getAttribute('aria-label')).toBe('Follow us on X');
    defineBrandElement(window);
    expect(document.querySelectorAll('#kb-brand-style').length).toBe(1);
    expect(BRAND_ELEMENT_CSS.startsWith('@layer kbach-icons{:where(kb-brand){')).toBe(true);
  });
});

describe('<BrandIcon> in React Native', () => {
  it('takes its size and color from the style, and keeps the rest for its box', () => {
    drawn.svg = [];
    drawn.paths = [];
    renderToStaticMarkup(<native.BrandIcon name="telegram" style={[{ width: 32, height: 32 }, { color: '#123456', margin: 4 }]} title="Telegram" />);
    expect(drawn.svg[0]).toMatchObject({ width: 32, height: 32, fill: '#123456', accessibilityLabel: 'Telegram', accessibilityRole: 'image' });
    expect(drawn.svg[0]!.style).toEqual({ margin: 4 });
    expect(drawn.paths[0]!.d).toBe(BRAND_ICONS.telegram.path);
  });

  it('draws a full-color logo with its gradients, and leaves out what this react-native-svg lacks', () => {
    drawn.parts = [];
    drawn.paths = [];
    renderToStaticMarkup(<native.BrandIcon name="telegram" variant="brand" />);
    expect(drawn.parts).toEqual(expect.arrayContaining(['G', 'Defs', 'LinearGradient', 'Stop']));
    expect(drawn.paths.map((p) => p.fill)).toContain('url(#kb-telegram-0)');
    drawn.parts = [];
    drawn.paths = [];
    renderToStaticMarkup(<native.BrandIcon name="google-meet" variant="brand" />);
    expect(drawn.paths.length).toBeGreaterThan(0);
    expect(drawn.paths.every((p) => p.filter === undefined)).toBe(true);
  });

  it("writes every gradient offset in a way react-native-svg reads: it takes '.5' for 0", () => {
    drawn.stops = [];
    for (const name of brandNames) renderToStaticMarkup(<native.BrandIcon name={name} variant="brand" />);
    const offsets = drawn.stops.map((p) => String(p.offset)).filter((offset) => offset !== 'undefined');
    expect(offsets.length).toBeGreaterThan(50);
    expect(offsets.filter((offset) => !/^\d+(\.\d+)?%?$/.test(offset))).toEqual([]); // (its own pattern)
  });

  it('draws badge as a square and the logo', () => {
    drawn.rects = [];
    renderToStaticMarkup(<native.BrandIcon name="whatsapp" variant="badge" />);
    expect(drawn.rects[0]).toMatchObject({ fill: '#25D366', rx: 5.5 });
  });

  it('is a plain svg on Expo Web, carrying the dataSet Kbach gives it', () => {
    const html = renderToStaticMarkup(<nativeWeb.BrandIcon name="reddit" dataSet={{ kb: 'size-6 text-gray-12' }} testID="logo" />);
    expect(html).toContain('data-kb="size-6 text-gray-12"');
    expect(html).toContain('data-testid="logo"');
    expect(html).toContain('aria-hidden="true"');
  });
});
