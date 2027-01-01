import { ICON_STROKE, round2, splitShapes, type IconNode, type IconPart, type Pen } from './drawing';
import { ICON_SOLID } from './meta.generated';
import { SOLID_DETAILS, SOLID_PATHS, SOLID_SEAMS } from './solidPaths';

/**
 * The solid look. Every part has a job, one letter (geometry.ts's `SOLID_JOBS` lists them): the
 * bodies are filled, and each other part is drawn or cut out of them.
 */

/** An icon of nothing but lines (an arrow, a check) in solid: bolder, to stand beside the filled ones. */
export const SOLID_STROKE = 2.25;
/** A line beside a fill in solid (a handle, a stem): thinner than this it looks left over from the outline. */
const LINE = 2;
/** Every gap in solid: a divider, a detail, the space around a piece on top. As wide as the line it stands for. */
const GAP = 1.5;
/** A fine cut, in a flat body or between two parts (`SOLID_SEAMS`): half the outline's line. */
const SEAM = ICON_STROKE / 2;
/** How far the mouth of a gap is rounded, where it runs straight out through an edge. */
const MOUTH_ROUND = 0.7;
/** A dot cut out of a fill: larger than drawn, or it closes up at small sizes. */
const DOT = 2.1;

/** Each part's job, and the short line that carries its cut on through the edge (geometry.ts's `solidJobs`). */
function solidJobsOf(name: string): { jobs: string; through: Record<number, string> } {
  const [jobs, ...lines] = (ICON_SOLID as Record<string, string>)[name].split('|');
  const through: Record<number, string> = {};
  for (const line of lines) through[parseInt(line, 10)] = line.replace(/^\d+/, '');
  return { jobs, through };
}

const fillsSomething = (jobs: string) => /[FP]/.test(jobs);

/** Whether solid fills something. An icon of nothing but lines (an arrow) is only bolder there. */
export const hasFill = (name: string) => fillsSomething(solidJobsOf(name).jobs);

/** The parts as solid draws them: a few are drawn again for it. */
export function solidParts(name: string, parts: IconPart[]): IconPart[] {
  const redrawn = (SOLID_PATHS as Record<string, Readonly<Record<number, string>> | undefined>)[name];
  return redrawn ? parts.map((part, i) => ({ ...part, d: redrawn[i] ?? part.d })) : parts;
}

/** A line of no length, for a dot. */
const isDot = (d: string) => /h\.01$/.test(d);

export function solidNodes(name: string, parts: IconPart[], pen: Pen): IconNode[] {
  const { jobs, through } = solidJobsOf(name);
  return fillsSomething(jobs) ? filledNodes(name, parts, jobs, through, pen) : boldLines(parts, jobs, pen);
}

/** Nothing to fill: the outline, bolder. A small line (N) keeps its weight, and a slash its gap. */
function boldLines(parts: IconPart[], jobs: string, pen: Pen): IconNode[] {
  const bold = { 'stroke-width': SOLID_STROKE };
  const lines = parts.map(({ d }, i) => pen.line(d, i, jobs[i] === 'N' ? ICON_STROKE : undefined));
  const slash = jobs.indexOf('S');
  if (slash < 0) return [{ tag: 'g', attrs: bold, children: lines }];

  const gap = pen.ink(slash, parts[slash].d, '#000', { width: SOLID_STROKE + 2 * GAP });
  const others = lines.filter((line) => line.index !== slash);
  return [pen.mask('s', [gap]), { tag: 'g', attrs: bold, children: [pen.masked('s', others), lines[slash]] }];
}

/**
 * The bodies, under a mask that cuts out the rest. The mask starts white (all shown) and is painted
 * in the parts' order: a cut is black, and a piece on top blacks out a gap around itself, then
 * whitens its own shape.
 */
function filledNodes(name: string, parts: IconPart[], jobs: string, through: Record<number, string>, pen: Pen): IconNode[] {
  const shown: IconNode[] = [];
  const paint: IconNode[] = [];
  const ends: IconNode[] = [];

  parts.forEach(({ d }, i) => {
    const shape = shownPart(jobs[i], d, i, pen);
    if (shape) shown.push(shape);
    const coversPage = jobs.slice(0, i).includes('W');
    paint.push(...maskPaint(jobs[i], d, i, coversPage, pen));
    if (through[i]) ends.push(...gapEnds(through[i], i, pen));
  });
  paint.push(...ends);

  // after the parts, or a piece on top would paint its own detail over
  const [part, details] = ownCuts(SOLID_DETAILS, name);
  for (const d of details) paint.push(note(d, part, pen));
  const [meeting, seams] = ownCuts(SOLID_SEAMS, name);
  for (const d of seams) paint.push(pen.ink(meeting, d, '#000', { width: SEAM }));

  return paint.length ? [pen.mask('s', paint), pen.masked('s', shown)] : [pen.masked(undefined, shown)];
}

/** The cuts only solid has, and the part they move with. */
function ownCuts(cuts: Readonly<Record<string, readonly [number, string] | undefined>>, name: string): [number, string[]] {
  const [part, d] = cuts[name] ?? [0, ''];
  return [part, splitShapes(d).filter(Boolean)];
}

/** What a part with this job shows. A cut shows nothing. */
function shownPart(job: string, d: string, index: number, pen: Pen): IconNode | undefined {
  switch (job) {
    case 'F':
    case 'P':
      return pen.body(d, index);
    case 'L':
    case 'S':
    case 'W':
      return pen.line(d, index, LINE);
  }
}

/** What a part with this job paints in the mask. `coversPage`: a page (W) lies under it. */
function maskPaint(job: string, d: string, index: number, coversPage: boolean, pen: Pen): IconNode[] {
  switch (job) {
    case 'F':
      // a body drawn over a page covers its clear inside (a printer over its paper)
      return coversPage ? [pen.ink(index, d, '#fff', { filled: true })] : [];
    case 'P':
      return [
        pen.ink(index, d, '#000', { width: ICON_STROKE + 2 * GAP, filled: true }),
        pen.ink(index, d, '#fff', { filled: true }),
      ];
    case 'S':
      return [pen.ink(index, d, '#000', { width: LINE + 2 * GAP }), pen.ink(index, d, '#fff', { width: LINE })];
    case 'W':
      return [pen.inside(index, d), pen.ink(index, d, '#fff', { width: LINE })];
    case 'D':
    case 'E':
      return [pen.ink(index, d, '#000', { width: GAP })];
    case 'N':
      return [note(d, index, pen)];
    case 'H':
      return [pen.ink(index, d.replace(/z?$/, 'z'), '#000', { filled: true })];
    default:
      return [];
  }
}

/** A small line or dot, cut out. */
const note = (d: string, index: number, pen: Pen) => pen.ink(index, d, '#000', { width: isDot(d) ? DOT : undefined });

/** Where a part's cut runs on through an edge. */
const gapEnds = (through: string, index: number, pen: Pen): IconNode[] =>
  splitShapes(through).map((d) => {
    const mouth = roundedMouth(d);
    return mouth ? pen.inside(index, mouth) : pen.ink(index, d, '#000', { width: GAP });
  });

/** A gap's end with its mouth rounded, where it leaves straight through the edge (written with an L). */
function roundedMouth(d: string): string | undefined {
  const straight = /^M([\d.-]+) ([\d.-]+)L([\d.-]+) ([\d.-]+)$/.exec(d);
  if (!straight) return undefined;
  const [x, y, toX, toY] = straight.slice(1).map(Number);
  const length = Math.hypot(toX - x, toY - y);
  const [ux, uy] = [(toX - x) / length, (toY - y) / length];
  const spot = (along: number, across: number) =>
    `${round2(x + ux * along - uy * across)} ${round2(y + uy * along + ux * across)}`;

  const half = GAP / 2;
  const edge = ICON_STROKE / 2;
  // each side: along the gap, round the corner, and out past the edge
  const side = (way: 1 | -1) => [
    spot(edge - MOUTH_ROUND, way * half),
    spot(edge, way * half),
    spot(edge, way * (half + MOUTH_ROUND)),
    spot(edge + 1, way * (half + MOUTH_ROUND)),
  ];
  const [a, b] = [side(1), side(-1)];
  return (
    `M${spot(-0.2, half)}L${a[0]}Q${a[1]} ${a[2]}L${a[3]}` + // out along one side
    `L${b[3]}L${b[2]}Q${b[1]} ${b[0]}L${spot(-0.2, -half)}z` // and back along the other
  );
}
