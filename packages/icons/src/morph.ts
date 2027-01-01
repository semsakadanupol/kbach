import { iconParts, type IconNode, type IconVariant } from './drawing';
import { bend, ease } from './morphBend';
import { nodesOf } from './morphNodes';
import { mix, shapesOf, type Look, type Shape } from './morphShapes';
import { iconPlan } from './plan';
import { waterPlan } from './water';

export type { Look };

/** How long a change takes when nothing says (ms): long enough to follow, short enough for a button. Water needs a little more. */
const BEND_DURATION = 520;
const WATER_DURATION = 700;

/** How full a look is: the water rises to the fuller one. */
const FULLNESS: Record<IconVariant, number> = { outline: 0, duotone: 1, solid: 2 };

const same = (a: Look, b: Look) => a.name === b.name && a.variant === b.variant && a.tone === b.tone;

/** Water between two looks of one icon, from one level to another (0 to 1). */
type Water = { below: Look; above: Look; from: number; to: number };

/** The water's level at `u`: nearly steady, so it can be followed. */
const levelAt = ({ from, to }: Water, u: number) => mix(from, to, mix(u, ease(u), 0.6));

/**
 * A change from one icon, or one look, to another, drawn frame by frame (the `morph` prop):
 *
 *   another look of the same icon   water rises to the fuller look, or drains from it (water.ts)
 *   another icon                    each part bends into its nearest match in the other (morphBend.ts)
 *
 * It gives the nodes for any moment. What runs the clock and puts them on the screen is
 * morphDom.ts on the web and useMorph.ts on a phone. A change can be interrupted: the next one
 * starts from the shapes on screen, not from an icon.
 */
export class Morph {
  private shapesAt?: (u: number) => Shape[];
  private water?: Water;
  private look: Look;

  /** `id` starts every mask's and clip's name: unique to this drawing. */
  constructor(
    private readonly id: string,
    from: Look,
    private readonly explicitStroke = false,
  ) {
    this.look = from;
  }

  /** Turns to another look. `u` is how far the change under way has come (0 to 1; 1 when none is). False when there's nothing to draw. */
  change(to: Look, u = 1): boolean {
    const from = this.look;
    this.look = to;
    if (same(from, to) || !iconParts(from.name) || !iconParts(to.name)) return false;

    const isUnderWay = u < 1;
    const onScreen = isUnderWay ? this.shapesAt?.(u) : undefined;
    const waterBefore = isUnderWay ? this.water : undefined;
    this.water = undefined;
    this.shapesAt = undefined;

    if (from.name === to.name && !onScreen) this.water = waterBetween(from, to, waterBefore, u);
    else this.shapesAt = bend(onScreen ?? shapesOf(from), shapesOf(to));
    return true;
  }

  /** How long the change under way takes, unless the icon says. */
  get duration(): number {
    return this.water ? WATER_DURATION : BEND_DURATION;
  }

  /** What to draw at `u` (0 to 1). */
  at(u: number): IconNode[] {
    if (this.shapesAt) return nodesOf(this.shapesAt(u), this.id, this.look.tone);
    if (!this.water) return [];
    const { below, above } = this.water;
    return waterPlan(below.name, this.plan(below, 'd'), this.plan(above, 'e'), this.id, 1, levelAt(this.water, u), u * 0.75);
  }

  private plan({ name, variant, tone }: Look, suffix: string): IconNode[] {
    return iconPlan(name, { id: this.id + suffix, variant, tone, explicitStroke: this.explicitStroke }) ?? [];
  }
}

/** The fuller look is below the water, so it shows as the water rises. */
function waterBetween(from: Look, to: Look, before: Water | undefined, u: number): Water {
  const rises = FULLNESS[to.variant] >= FULLNESS[from.variant];
  const [below, above] = rises ? [to, from] : [from, to];
  const [empty, full] = [0, 1];
  // turned back half way: from the level it's at
  const turnsBack = before && same(before.below, below) && same(before.above, above);
  const start = rises ? empty : full;
  return { below, above, from: turnsBack ? levelAt(before, u) : start, to: rises ? full : empty };
}
