import type { IconVariant } from './drawing';
import { ICON_MOTIONS } from './motions';
import type { IconName } from './paths';
import { drawsWater, ICON_EFFECTS, type IconEffect } from './plan';

/** The animations, the same on the web and on a phone. */
export const ICON_ANIMATIONS = [
  'auto', 'draw', 'fill', 'pop', 'sparkle', 'spin', 'pulse', 'beat', 'bounce', 'shake', 'wiggle', 'float', 'ping',
] as const;
export type IconAnimation = (typeof ICON_ANIMATIONS)[number];

/** What an `animate` prop asks for: on its own (true) it's the icon's own motion. */
export const animationOf = (animate?: IconAnimation | boolean): IconAnimation | undefined => (animate === true ? 'auto' : animate || undefined);

/**
 * When an animation plays, on the web: always; while the icon, or the nearest button, link or
 * `group` around it, is hovered, pressed or focused (hover.ts); while any ancestor with the `group`
 * class is hovered or holds the focus; or once it scrolls into view. On a phone
 * `always` and `in-view` play when the icon appears, and `hover` and `group-hover` don't play.
 */
export const ICON_TRIGGERS = ['always', 'hover', 'group-hover', 'in-view'] as const;
export type IconTrigger = (typeof ICON_TRIGGERS)[number];

/** How long one round of each takes (ms), and whether it loops when `repeat` isn't given. */
export const ANIMATION_DEFAULTS: Record<IconAnimation, { duration: number; loop: boolean }> = {
  // each icon's own length: motions.ts
  auto: { duration: 1800, loop: true },
  draw: { duration: 900, loop: false },
  fill: { duration: 2400, loop: false },
  pop: { duration: 500, loop: false },
  sparkle: { duration: 1800, loop: true },
  spin: { duration: 1000, loop: true },
  pulse: { duration: 1600, loop: true },
  beat: { duration: 1200, loop: true },
  bounce: { duration: 1000, loop: true },
  shake: { duration: 1200, loop: true },
  wiggle: { duration: 1400, loop: true },
  float: { duration: 2400, loop: true },
  ping: { duration: 1400, loop: true },
};

/** `draw` on a look with a fill: the lines, then the water. */
export const WATER_DURATION = 1800;

/** `draw` with water: when in the round the lines are done, and when the water starts and ends. */
export const DRAW_LINES = 0.48;
export const WATER_FROM = 0.3;
/** How the water's level moves: nearly steady, so it can be followed, soft at both ends. */
export const WATER_CURVE = [0.35, 0.2, 0.6, 0.85] as const;
/** `fill`: when the water has reached the other side, and when it turns back. */
export const TIDE = [0.42, 0.58] as const;

/** How much of a step is movement. The rest is a pause, so the steps can be counted. */
const STEP_MOVES = 0.72;
/** When a front that comes in `steps` moves, and how far: [from, to, level before, level after], all 0 to 1. */
export const stepsOf = (steps: number) =>
  Array.from({ length: steps }, (_, i) => [i / steps, steps === 1 ? 1 : (i + STEP_MOVES) / steps, i / steps, (i + 1) / steps] as const);

/** One round of an icon's animation when no duration is given, in ms. */
export function roundOf(animate: IconAnimation, name: string, variant?: IconVariant): number {
  if (animate === 'auto') return ICON_MOTIONS[name as IconName]?.duration ?? ANIMATION_DEFAULTS.auto.duration;
  if (animate === 'draw' && drawsWater(name, variant)) return WATER_DURATION;
  return ANIMATION_DEFAULTS[animate].duration;
}

/** What plan.ts must draw for an animation besides the icon. */
export const effectOf = (animate?: IconAnimation): IconEffect | undefined =>
  (ICON_EFFECTS as readonly string[]).includes(animate ?? '') ? (animate as IconEffect) : undefined;

/**
 * Where a part's dash starts in `draw`, in lengths of the part: 1 is out of sight, just before its
 * start. The further back, the later its line appears, and all parts finish together.
 */
export const drawFrom = (index: number, count: number) => 1.04 + (count > 1 ? (index / (count - 1)) * 0.8 : 0);

export type MotionOptions = {
  /** Plays it again and again (true), once (false), or this many times. Each animation has its own default. */
  repeat?: boolean | number;
  /** One round, in ms. */
  duration?: number;
  /** Before it starts, in ms. */
  delay?: number;
};
