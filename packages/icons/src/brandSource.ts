/**
 * What `npm run brands` writes (scripts/brands.mts), made from the brand list and Simple Icons'
 * entries. Here rather than in the script so brands.test.ts can make the same and compare. Build
 * and test only: nothing that ships imports it.
 */

import type { BrandArt, OwnBrand } from './brandList';

/** The part of a Simple Icons entry this reads. */
export interface SimpleIcon {
  title: string;
  slug: string;
  hex: string;
  path: string;
  source?: string;
  guidelines?: string;
  license?: { type: string; url?: string };
}

/** The part of @iconify-json/logos (gilbarbara/logos, CC0) this reads: each logo's SVG markup and box. */
export interface LogoSet {
  width?: number;
  height?: number;
  icons: Record<string, { body: string; width?: number; height?: number }>;
}

/** Where the color logos come from: the set, its version, which brand takes which logo, and the ones drawn here. */
export interface ArtSource {
  logos: LogoSet;
  version: string;
  art: Record<string, BrandArt>;
  drawn: Record<string, { art?: string; badge?: string }>;
  /** Colors used in place of Simple Icons' own. */
  hex?: Record<string, string>;
}

/**
 * Path data moved and scaled onto another box (x → x·k + dx). Every command keeps its kind, so an
 * arc stays an arc: only its radii and end are scaled.
 */
export function fitPath(d: string, k: number, dx: number, dy: number): string {
  const n = (v: number) => String(Math.round(v * 1000) / 1000);
  const size: Record<string, number> = { m: 2, l: 2, t: 2, h: 1, v: 1, c: 6, s: 4, q: 4, a: 7, z: 0 };
  let first = true;
  return d.replace(/([a-z])([^a-z]*(?:e-?\d+[^a-z]*)*)/gi, (_, command: string, rest: string) => {
    const kind = command.toLowerCase();
    const each = size[kind]!;
    if (!each) return command;
    const values: number[] = [];
    let text = rest;
    while ((text = text.replace(/^[\s,]+/, ''))) {
      // an arc's two flags may be written with nothing between them
      const flag = kind === 'a' && [3, 4].includes(values.length % 7);
      const [found] = text.match(flag ? /^[01]/ : /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i) ?? [];
      if (!found) throw new Error(`not path data: ${text.slice(0, 20)}`);
      values.push(Number(found));
      text = text.slice(found.length);
    }
    return (
      command +
      values
        .map((v, i) => {
          const at = i % each;
          if (kind === 'a' && at >= 2 && at <= 4) return n(v);
          // a path's first m is absolute, however it's written
          const fixed = command !== kind || (kind === 'm' && first && i < 2);
          if (kind === 'a' && at < 2) return n(v * k);
          const down = kind === 'v' || (kind === 'a' ? at === 6 : kind !== 'h' && at % 2 === 1);
          return n(v * k + (fixed ? (down ? dy : dx) : 0));
        })
        .join(' ') +
      ((first = false), '')
    );
  });
}

/** What Simple Icons would have for a brand it lacks: the shapes of its logo in the other set, as one path on the 24 × 24 box. */
export function ownIcon(name: string, own: OwnBrand, logos: LogoSet): SimpleIcon {
  const about = { title: own.title, slug: name, hex: own.hex, source: own.source, guidelines: own.guidelines };
  if (own.path) return { ...about, path: own.path, license: { type: own.license ?? 'CC0-1.0' } };
  const icon = logos.icons[own.logo!];
  if (!icon) throw new Error(`@iconify-json/logos has no "${own.logo}" (for ${name})`);
  const [w, h] = [icon.width ?? logos.width ?? 16, icon.height ?? logos.height ?? 16];
  const k = 24 / Math.max(w, h);
  const paths = [...icon.body.matchAll(/<path\b[^>]*?\sd="([^"]+)"/g)].map((m) => fitPath(m[1]!, k, (24 - w * k) / 2, (24 - h * k) / 2));
  if (!paths.length || /<(circle|rect|ellipse|polygon|g)\b|\stransform=/.test(icon.body)) throw new Error(`${own.logo} (for ${name}) isn't only paths`);
  return { ...about, path: paths.join(''), license: { type: 'CC0-1.0 (gilbarbara/logos)' } };
}

const round = (n: number) => String(Math.round(n * 10000) / 10000);
const channels = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
const longHex = (c: string) => (/^#[0-9a-f]{3}$/i.test(c) ? '#' + [...c.slice(1)].map((x) => x + x).join('') : c).toLowerCase();
/** Black or near it, with no hue: what an `ink` logo draws in the text's color. */
const isDark = (c: string) => {
  const hex = longHex(c);
  if (c === 'black') return true;
  if (!/^#[0-9a-f]{6}$/.test(hex)) return false;
  const v = channels(hex.slice(1));
  return Math.max(...v) - Math.min(...v) < 24 && Math.max(...v) < 64;
};

/**
 * One brand's logo from the set, as markup on the 24 × 24 box: its ids made `kb-<name>-<n>`
 * (two logos' ids never meet), `style` turned into attributes, the colors the list says changed,
 * and the whole fitted, centered, in a `<g>` whose fill is what an element with none draws in.
 */
export function logoArt(name: string, art: BrandArt, logos: LogoSet): string {
  const o = typeof art === 'string' ? { logo: art } : art;
  const icon = logos.icons[o.logo];
  if (!icon) throw new Error(`@iconify-json/logos has no "${o.logo}" (for ${name})`);
  let body = icon.body;
  if (o.parts) body = topLevel(body).filter((_, i) => o.parts!.includes(i)).join('');
  const ids = [...body.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
  ids.forEach((id, i) => {
    const to = `kb-${name}-${i}`;
    body = body.split(`id="${id}"`).join(`id="${to}"`).split(`url(#${id})`).join(`url(#${to})`).split(`href="#${id}"`).join(`href="#${to}"`);
  });
  body = body.replace(/xlink:href=/g, 'href=');
  // mask-type:luminance is a mask's default; nothing else in the logos uses style
  body = body.replace(/\sstyle="mask-type:luminance"/g, '');
  if (/\sstyle=/.test(body)) throw new Error(`${o.logo} (for ${name}) has a style attribute: turn it into attributes here`);
  const colors = Object.fromEntries(Object.entries(o.colors ?? {}).map(([k, v]) => [longHex(k), v]));
  body = body.replace(/\s(fill|stroke|stop-color)="([^"]+)"/g, (all, attr: string, c: string) => {
    const to = colors[longHex(c)] ?? (o.ink && isDark(c) ? 'currentColor' : undefined);
    return to ? ` ${attr}="${to}"` : all;
  });
  const [x, y, w, h] = o.box ?? [0, 0, icon.width ?? logos.width ?? 256, icon.height ?? logos.height ?? 256];
  const s = 24 / Math.max(w, h);
  const move = `translate(${round((24 - w * s) / 2 - x * s)} ${round((24 - h * s) / 2 - y * s)}) scale(${round(s)})`;
  return `<g fill="${o.ink ? 'currentColor' : '#000'}" transform="${move}">${body}</g>`;
}

/** The top-level elements of SVG markup, each as its own markup. */
function topLevel(body: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (const m of body.matchAll(/<(\/?)[a-zA-Z][^>]*?(\/?)>/g)) {
    if (m[1]) depth--;
    else if (!m[2]) depth++;
    if (depth === 0) {
      parts.push(body.slice(start, m.index! + m[0].length));
      start = m.index! + m[0].length;
    }
  }
  return parts;
}

const key = (name: string) => (/^[a-z][a-z0-9]*$/.test(name) ? name : `'${name}'`);
const quote = (s: string) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

export function brandFiles(
  list: { name: string; brands: Record<string, string | OwnBrand> }[],
  icons: SimpleIcon[],
  version: string,
  source: ArtSource,
): { generated: string; notice: string } {
  const bySlug = new Map(icons.filter((i) => i && typeof i === 'object' && 'slug' in i).map((i) => [i.slug, i]));
  const entries: [string, SimpleIcon][] = [];
  for (const group of list) {
    for (const [name, slug] of Object.entries(group.brands)) {
      const icon = typeof slug === 'string' ? bySlug.get(slug) : ownIcon(name, slug, source.logos);
      if (!icon) throw new Error(`simple-icons ${version} has no "${slug}" (for ${name})`);
      entries.push([name, { ...icon, hex: source.hex?.[name] ?? icon.hex }]);
    }
  }
  const names = new Set(entries.map(([n]) => n));
  for (const n of [...Object.keys(source.art), ...Object.keys(source.drawn)]) {
    if (!names.has(n)) throw new Error(`${n} has a color logo but isn't in the brand list`);
    if (n in source.art && n in source.drawn) throw new Error(`${n} has a color logo from the set and one drawn here: keep one`);
  }
  const artOf = (name: string, i: SimpleIcon) => {
    if (name in source.art) return logoArt(name, source.art[name]!, source.logos);
    const drawn = source.drawn[name];
    return drawn?.art?.split('$path').join(i.path);
  };
  const extra = (name: string, i: SimpleIcon) => {
    const art = artOf(name, i);
    const badge = source.drawn[name]?.badge;
    return `${art ? `, art: ${quote(art)}` : ''}${badge ? `, badge: ${quote(badge)}` : ''}`;
  };

  const generated = `// Made by \`npm run brands\` from brandList.ts, brandDrawn.ts, brandCambodia.ts, simple-icons ${version} and
// @iconify-json/logos ${source.version} (these two CC0). Don't edit it by hand.
// Each logo is its owner's trademark: BRANDS.md has each one's license and brand guidelines.

/**
 * Each brand's logo: its name as the brand writes it, its color (hex, no #), its one-color path
 * on a 24 × 24 box, and, where there is one, its full-color logo (\`art\`, SVG markup on the
 * same box, ids \`kb-<name>-<n>\`) and what the badge look puts under the logo (\`badge\`).
 */
export const BRAND_ICONS: Record<BrandName, BrandEntry> = {
${entries.map(([name, i]) => `  ${key(name)}: { title: ${quote(i.title)}, hex: '${i.hex}', path: '${i.path}'${extra(name, i)} },`).join('\n')}
};

export interface BrandEntry {
  title: string;
  hex: string;
  path: string;
  art?: string;
  badge?: string;
}

export type BrandName =
${entries.map(([name]) => `  | '${name}'`).join('\n')};

/** The logos in groups, in the order the docs show them. */
export const brandGroups: { name: string; brands: BrandName[] }[] = [
${list.map((g) => `  { name: ${quote(g.name)}, brands: [${Object.keys(g.brands).map((n) => `'${n}'`).join(', ')}] },`).join('\n')}
];
`;

  const rows = entries.map(([name, i]) => {
    const license = i.license ? (i.license.url ? `[${i.license.type}](${i.license.url})` : i.license.type) : 'CC0-1.0 (Simple Icons)';
    const guide = i.guidelines ? `[guidelines](${i.guidelines})` : '';
    const link = i.source ? `[source](${i.source})` : '';
    const full = name in source.art ? 'logos' : source.drawn[name]?.art ? 'drawn here' : '';
    return `| \`${name}\` | ${i.title} | #${i.hex} | ${full} | ${license} | ${[guide, link].filter(Boolean).join(' · ')} |`;
  });
  // the ones with a shape of their own, traced from their owner's picture
  const traced = new Set(list.flatMap((g) => Object.entries(g.brands).filter(([n, b]) => typeof b !== 'string' && b.path && n !== 'kbach').map(([n]) => n)));
  const credits = entries
    .filter(([, i]) => i.license && /^CC-BY/.test(i.license.type))
    .map(([, i]) => `- ${i.title}: ${CREDITS[i.slug] ?? `used under ${i.license!.type}.`}`);

  const notice = `# Brand logos in kbach-icons

Most logos in \`kbach-icons/brands\` come from [Simple Icons](https://simpleicons.org) ${version},
which releases its work under CC0. **Each logo is a trademark of its owner.** Including one here
gives no right to use it: use a logo to point to the brand's own product or page, as its
guidelines allow, and read those guidelines before anything else (a logo on your own product,
a changed color or shape, a badge). Kbach and Simple Icons aren't affiliated with these brands.

The \`brand\` look draws a brand's own full-color logo, where there is one: its colors, the
shapes inside it and its gradients. Most come from [gilbarbara/logos](https://github.com/gilbarbara/logos)
(\`@iconify-json/logos\` ${source.version}, CC0); ${Object.keys(source.drawn).filter((n) => !traced.has(n)).map((n) => entries.find(([e]) => e === n)![1].title).join(', ')} are drawn
here on Simple Icons' shape, in the brand's colors. The others draw in the brand's one color;
those whose logo is black or gray draw in the text's color instead, so they show on a dark
screen. The \`badge\` look puts the one-color logo on a rounded square of its color; some
brands' guidelines don't allow that.

The banks and payment services of Cambodia are in neither set. Their logos are traced from each
owner's own app icon or site, in flat colors, and the owners gave no license for them: ask
the owner before you use one for more than pointing to its service.

${credits.length ? `## Credits\n\n${credits.join('\n')}\n\n` : ''}## The logos

| Name | Brand | Color | Full color | License | Brand's own pages |
| :-- | :-- | :-- | :-- | :-- | :-- |
${rows.join('\n')}
`;
  return { generated, notice };
}

// The attribution a CC BY license asks for, in the words the owner gives
const CREDITS: Record<string, string> = {
  android:
    'The Android robot is reproduced or modified from work created and shared by Google and used according to terms described in the Creative Commons 3.0 Attribution License.',
};
