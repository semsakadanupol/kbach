import { BRAND_ICONS, brandGroups, type BrandEntry, type BrandName } from './brands.generated';
import { nodesText, svgFile } from './svgText';

export { BRAND_ICONS, brandGroups };
export type { BrandEntry, BrandName };

/** One SVG element of a logo: its tag, its attributes as SVG spells them, what's inside it. */
export type BrandNode = { tag: string; attrs: Record<string, string | number>; children?: BrandNode[] };

/**
 * SVG markup as nodes: the markup the brands' file holds (tags and double-quoted attributes,
 * no text), not any SVG.
 */
export function parseSvg(text: string): BrandNode[] {
  const top: BrandNode[] = [];
  const open: BrandNode[][] = [top];
  for (const [, close, tag, rest, self] of text.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    if (close) {
      if (open.length > 1) open.pop();
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const [, k, v] of rest!.matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[k!] = v!;
    const node: BrandNode = { tag: tag!, attrs };
    open[open.length - 1]!.push(node);
    if (!self) open.push((node.children = []));
  }
  return top;
}

const parsed = new Map<string, BrandNode[]>();
const nodesOf = (text: string) => {
  let nodes = parsed.get(text);
  if (!nodes) parsed.set(text, (nodes = parseSvg(text)));
  return nodes;
};

/** Markup with its `kb-<name>-<n>` ids made `<id>-<n>`: a logo's own, for one drawing of it. */
const withIds = (text: string, name: string, id: string | undefined) => (id ? text.split(`kb-${name}-`).join(`${id}-`) : text);

/** Every brand's name, in the order of the groups. */
export const brandNames = brandGroups.flatMap((g) => g.brands);

/**
 * The three looks of a logo:
 *   mono   one color, the text's (`text-*` classes color it, like any icon)
 *   brand  the brand's own logo in full color (its colors, the shapes inside, its gradients)
 *          where the set has it; otherwise its one color, and a black or gray logo (X, GitHub,
 *          Apple) keeps the text's color, as those brands draw it white on dark
 *   badge  the logo on a rounded square of the brand's color, white (black on a light color)
 */
export const BRAND_VARIANTS = ['mono', 'brand', 'badge'] as const;
export type BrandVariant = (typeof BRAND_VARIANTS)[number];

const channels = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Relative luminance, as WCAG measures it: 0 black, 1 white. */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
/** Black, white or gray: a logo with no hue of its own, which draws in the text's color. */
export function isMonochrome(hex: string): boolean {
  const c = channels(hex);
  return Math.max(...c) - Math.min(...c) < 24 && luminance(hex) < 0.06;
}

// the logo inside a badge: 62% of the box, centered
const INSET = 'translate(4.56 4.56) scale(.62)';

/**
 * What to draw for one logo in one look, as nodes. Undefined for a name the set lacks. A
 * full-color logo's gradients have ids, `kb-<name>-<n>`; `id` makes them `<id>-<n>`, for a page
 * that draws the same logo twice and may hide the first (a hidden gradient paints nothing).
 */
export function brandPlan(name: string, variant: BrandVariant = 'mono', o: { id?: string } = {}): BrandNode[] | undefined {
  const brand = (BRAND_ICONS as Record<string, BrandEntry>)[name];
  if (!brand) return undefined;
  const color = `#${brand.hex}`;
  if (variant === 'badge') {
    const under = brand.badge ? nodesOf(withIds(brand.badge, name, o.id)) : [{ tag: 'rect', attrs: { width: 24, height: 24, rx: 5.5, fill: color } }];
    const ink = brand.badge || luminance(brand.hex) <= 0.45 ? '#fff' : '#000';
    return [...under, { tag: 'g', attrs: { transform: INSET }, children: [{ tag: 'path', attrs: { d: brand.path, fill: ink } }] }];
  }
  if (variant === 'brand' && brand.art) return nodesOf(withIds(brand.art, name, o.id));
  const fill = variant === 'brand' && !isMonochrome(brand.hex) ? color : 'currentColor';
  return [{ tag: 'path', attrs: { d: brand.path, fill } }];
}

/** Whether a brand's `brand` look is its full-color logo (true), or its one color. */
export const hasBrandArt = (name: BrandName): boolean => !!BRAND_ICONS[name]?.art;

/** The brand's name as it writes it ("YouTube"), for a label. */
export const brandTitle = (name: BrandName): string => BRAND_ICONS[name].title;

/**
 * One logo as the text of an `.svg` file (a download, an <img>), titled with the brand's name.
 * `color` is what a mono logo (and a black one in `brand`) is drawn in: black when not given.
 */
export function brandSvg(name: string, variant: BrandVariant = 'mono', o: { size?: number; color?: string; id?: string } = {}): string | undefined {
  const nodes = brandPlan(name, variant, { id: o.id });
  if (!nodes) return undefined;
  const title = (BRAND_ICONS as Record<string, { title: string }>)[name]!.title;
  return svgFile({ fill: 'currentColor' }, nodesText(nodes), { ...o, title });
}
