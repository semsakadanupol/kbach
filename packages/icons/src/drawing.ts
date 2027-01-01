import { ICON_KINDS } from './meta.generated';
import { ICON_PATHS } from './paths';

/** What every look is drawn with: the nodes of a drawing, and the pen that makes them. */

/** The set's one line width, on the 24 grid. Not an option: every icon is drawn for it. */
export const ICON_STROKE = 1.5;

/** The three looks: lines (the drawing as it is), solid (filled, details cut out), duotone (lines over a tint). */
export const ICON_VARIANTS = ['outline', 'solid', 'duotone'] as const;
export type IconVariant = (typeof ICON_VARIANTS)[number];

/** What a node is for, so each renderer can animate it its own way (motion.ts, native.tsx). */
export type IconRole =
  | 'stroke'
  | 'fill'
  | 'tone'
  | 'ping'
  | 'star'
  /** What a part paints in a mask: it moves with the part. */
  | 'cut'
  /** Everything, for an icon that moves as one (`auto`). */
  | 'all'
  /** The two nested groups of a front: one that moves with it, and the same undone for the drawing inside (water.ts). */
  | 'water'
  | 'unwater'
  /** The paler edge that runs ahead of it. */
  | 'ahead';

/**
 * One element of a drawn icon, for any renderer: React DOM and `<kb-icon>` make SVG elements of
 * it, React Native makes react-native-svg components. Attribute names are SVG's (`stroke-width`,
 * `maskUnits`); React's camelCase is `reactAttrs()`.
 */
export type IconNode = {
  tag: 'path' | 'g' | 'mask' | 'rect' | 'clipPath';
  attrs: Record<string, string | number>;
  role?: IconRole;
  /** How a front's group moves: as a CSS transform for the web, and as a matrix for a phone (water.ts). */
  moves?: { css: string; at: (level: number, flow: number) => number[] };
  /** The part's place in the icon (for a stroke or fill), or the star's (for a sparkle). */
  index?: number;
  children?: IconNode[];
};

/** One part of an icon: its path (it starts with an absolute M), and what it is (geometry.ts's `classify`). */
export type IconPart = { d: string; kind: string };

export function iconParts(name: string): IconPart[] | undefined {
  const d = (ICON_PATHS as Record<string, string>)[name];
  if (!d) return undefined;
  const kinds = (ICON_KINDS as Record<string, string>)[name];
  return splitShapes(d).map((part, i) => ({ d: part, kind: kinds[i] ?? 'l' }));
}

/** A path's shapes, as paths: each starts with an absolute M. */
export const splitShapes = (d: string): string[] => d.split(/(?=M)/);

/** Two decimals: enough on the 24 grid. */
export const round2 = (value: number) => Math.round(value * 100) / 100;

// a mask covers a little past the box, for strokes on its edge
export const MASK_BOX = { x: -2, y: -2, width: 28, height: 28 };
/** The same for `auto`, whose parts may move past the box (native.tsx draws that much too). */
export const ROOM = 6;
const ROOMY_BOX = { x: -ROOM, y: -ROOM, width: 24 + 2 * ROOM, height: 24 + 2 * ROOM };

type PenOptions = {
  /** The drawing's id: its masks' ids start with it. */
  id: string;
  /** The tint's color. The icon's own, paler, when not given. */
  tone?: string;
  /** Write the line width on the masks' paths too. */
  explicitStroke?: boolean;
  /** The parts move on their own, so the masks need room around the box. */
  apart: boolean;
};

/** Makes the nodes of one drawing. */
export function penFor({ id, tone, explicitStroke, apart }: PenOptions) {
  const box = apart ? ROOMY_BOX : MASK_BOX;
  return {
    apart,

    /** A mask that shows everything but what `cuts` paints black in it. */
    mask: (suffix: string, cuts: IconNode[]): IconNode => ({
      tag: 'mask',
      attrs: { id: id + suffix, maskUnits: 'userSpaceOnUse', ...box },
      children: [{ tag: 'rect', attrs: { ...box, fill: '#fff', stroke: 'none' } }, ...cuts],
    }),

    /** A group under one of the masks, or under none. */
    masked: (suffix: string | undefined, children: IconNode[]): IconNode => ({
      tag: 'g',
      attrs: suffix ? { mask: `url(#${id}${suffix})` } : {},
      children,
    }),

    /** A part as a line. `width` only when it isn't the icon's own. */
    line: (d: string, index: number, width?: number): IconNode => ({
      tag: 'path',
      attrs: width ? { d, 'stroke-width': width } : { d },
      role: 'stroke',
      index,
    }),

    /** A filled part. It inherits the stroke, so it reaches its outline's outer edge. */
    body: (d: string, index: number): IconNode => ({
      tag: 'path',
      attrs: { d, fill: 'currentColor' },
      role: 'fill',
      index,
    }),

    /** Duotone's tint. `evenodd` leaves the holes in `d` clear. */
    tint: (d: string, options: { evenodd?: boolean; index?: number } = {}): IconNode => ({
      tag: 'path',
      attrs: {
        d,
        fill: tone ?? 'currentColor',
        'fill-opacity': tone ? 1 : 0.2,
        stroke: 'none',
        ...(options.evenodd ? { 'fill-rule': 'evenodd' } : {}),
      },
      role: 'tone',
      ...(options.index === undefined ? {} : { index: options.index }),
    }),

    /** In a mask: a line, or with `filled` its inside too. Black cuts out, white puts back. */
    ink: (
      index: number,
      d: string,
      color: '#000' | '#fff',
      { width = explicitStroke ? ICON_STROKE : undefined, filled = false }: { width?: number; filled?: boolean } = {},
    ): IconNode => ({
      tag: 'path',
      attrs: { d, fill: filled ? color : 'none', stroke: color, ...(width ? { 'stroke-width': width } : {}) },
      role: 'cut',
      index,
    }),

    /** In a mask: cuts out only the inside of a shape, not its line. */
    inside: (index: number, d: string): IconNode => ({
      tag: 'path',
      attrs: { d, fill: '#000', stroke: 'none' },
      role: 'cut',
      index,
    }),
  };
}

export type Pen = ReturnType<typeof penFor>;
