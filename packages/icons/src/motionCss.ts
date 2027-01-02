import type { IconNode, IconVariant } from './drawing';
import {
  ANIMATION_DEFAULTS,
  DRAW_LINES,
  drawFrom,
  stepsOf,
  TIDE,
  WATER_CURVE,
  WATER_DURATION,
  WATER_FROM,
  type IconAnimation,
  type MotionOptions,
} from './motion';
import { ICON_MOTIONS } from './motions';
import { ALL } from './moves';
import { ownFrames, r3, type OwnFrames } from './own';
import type { IconName } from './paths';
import { drawsWater } from './plan';
import { fillFront } from './fills';
import { WAVE_AHEAD } from './water';
import { middleOf } from './whole';

/**
 * The animations on the web: the CSS, and the classes, variables and attributes an icon carries for
 * it. nativeBoxMotion.tsx and nativePartMotion.ts do the same on a phone.
 */

// ── What an icon carries ────────────────────────────────────────────────────

/** The animations that turn or grow the whole icon, and so need its middle. */
const ABOUT_MIDDLE: ReadonlySet<string> = new Set<IconAnimation>(['pop', 'spin', 'beat', 'wiggle', 'ping']);

/** The CSS variables for an icon's options, and for where its middle is when that isn't the box's. */
export function motionVars({ repeat, duration, delay }: MotionOptions, animate?: IconAnimation, name = ''): Record<string, string> {
  const vars: Record<string, string> = {};
  if (animate && ABOUT_MIDDLE.has(animate)) {
    const [x, y] = middleOf(name);
    if (x !== 12 || y !== 12) vars['--kb-middle'] = `${r3((x / 24) * 100)}% ${r3((y / 24) * 100)}%`;
  }
  if (repeat === true) vars['--kb-icon-repeat'] = 'infinite';
  else if (repeat === false) vars['--kb-icon-repeat'] = '1';
  else if (repeat !== undefined) vars['--kb-icon-repeat'] = String(repeat);
  if (duration !== undefined) vars['--kb-icon-duration'] = duration + 'ms';
  if (delay !== undefined) vars['--kb-icon-delay'] = delay + 'ms';
  return vars;
}

/**
 * The svg's data attributes that only one animation needs: whose own motion it plays, where its
 * water rests, and whether it stays filled while the pointer is there (`data-kb-hold`).
 */
export function motionData(
  animate: IconAnimation | undefined,
  name: string,
  variant?: IconVariant,
  { trigger, repeat }: { trigger?: string | null; repeat?: boolean | number } = {},
): Record<string, string> {
  if (animate === 'auto') return { 'data-kb-own': name };
  const isFilled = animate === 'fill' || (animate === 'draw' && drawsWater(name, variant));
  if (!isFilled) return {};
  const { steps } = fillFront(name);
  const onHover = trigger === 'hover' || trigger === 'group-hover';
  const again = repeat === true || (typeof repeat === 'number' && repeat !== 1);
  return {
    'data-kb-water': animate === 'fill' && variant !== 'solid' ? 'empty' : 'full',
    ...(steps > 1 ? { 'data-kb-steps': String(steps) } : {}),
    ...(animate === 'fill' && onHover && !again ? { 'data-kb-hold': '' } : {}),
  };
}

type RoleAttrs = { class?: string; style?: Record<string, string>; pathLength?: number };

/** A node's class and its place, for the rules below (only when the icon animates). `count` is how many parts the icon has. */
export function roleAttrs(node: IconNode, animate: IconAnimation | undefined, count: number): RoleAttrs {
  const { role, index = 0 } = node;
  if (role === 'ping') return { class: 'kb-ping' };
  if (role === 'star') return { class: 'kb-star', style: { '--kb-i': String(index) } };
  if (!role || !animate) return {};
  if (role === 'water' || role === 'unwater') return { class: 'kb-' + role, style: { transform: node.moves!.css } };
  if (role === 'ahead') return { class: 'kb-ahead' };

  if (animate === 'auto') {
    if (role === 'all') return { class: ownClass(ALL) };
    const isLine = role === 'stroke' || role === 'cut';
    return isLine ? { class: ownClass(index), pathLength: 1 } : { class: ownClass(index) };
  }
  if (animate === 'draw' && role === 'stroke') {
    return { class: 'kb-p', style: { '--kb-from': r3(drawFrom(index, count)) + 'px' }, pathLength: 1 };
  }
  return {};
}

const ownClass = (part: number) => (part === ALL ? 'kb-all' : 'kb-i' + part);

// ── The pieces the rules are written with ───────────────────────────────────

const delay = 'var(--kb-icon-delay,0s)';
const duration = (name: IconAnimation) => `var(--kb-icon-duration,${ANIMATION_DEFAULTS[name].duration}ms)`;
const repeat = (name: IconAnimation) => `var(--kb-icon-repeat,${ANIMATION_DEFAULTS[name].loop ? 'infinite' : 1})`;

/** An icon that plays this animation. */
const on = (name: IconAnimation) => `[data-kb-animate=${name}]`;
const keyframes = (name: string, frames: string) => `@keyframes kb-icon-${name}{${frames}}`;
/** The `animation` value for the keyframes of the same name. */
const play = (name: IconAnimation, easing: string) =>
  `kb-icon-${name} ${duration(name)} ${easing} ${delay} ${repeat(name)} both`;
const percent = (share: number) => r3(share * 100) + '%';

// ── auto: each icon's own motion ────────────────────────────────────────────

/** The CSS of one icon's own motion (`animate="auto"`), from its recipe. A server-rendered page can add it to its `<style>` with ICON_MOTION_CSS. */
export function iconMotionCss(name: IconName): string {
  const recipe = ICON_MOTIONS[name];
  if (!recipe) return '';
  return ownFrames(name, recipe)
    .map((frames) => partMotionCss(name, frames, recipe.duration))
    .join('');
}

function partMotionCss(name: IconName, frames: OwnFrames, round: number): string {
  const { part, about, times, transform, opacity, dash } = frames;
  const id = `kb-own-${name}-${part === ALL ? 'all' : part}`;

  const declarations = times.map((_, k) => {
    const list: string[] = [];
    if (transform) list.push(`transform:${transform[k]}`);
    if (opacity) list.push(`opacity:${r3(opacity[k])}`);
    if (dash) list.push(`stroke-dashoffset:${r3(dash[k])}px`);
    return list.join(';');
  });
  // a frame like both its neighbours says nothing
  const isNeeded = (k: number) =>
    k === 0 ||
    k === times.length - 1 ||
    declarations[k] !== declarations[k - 1] ||
    declarations[k] !== declarations[k + 1];
  const steps = times.map((time, k) => (isNeeded(k) ? `${r3(time * 100)}%{${declarations[k]}}` : ''));

  const rule: string[] = [];
  if (dash) rule.push('stroke-dasharray:1 3');
  // it turns about a transform-origin, not by distances of its own: on a zoomed page Safari
  // zooms the distances in an svg's transform again, so they must stay small
  if (transform) rule.push(`transform-origin:${r3(about[0])}px ${r3(about[1])}px`);
  rule.push(`animation:${id} var(--kb-icon-duration,${round}ms) linear ${delay} var(--kb-icon-repeat,infinite) both`);

  return `@keyframes ${id}{${steps.join('')}}` + `[data-kb-own=${name}] .${ownClass(part)}{${rule.join(';')}}`;
}

// ── draw and fill: lines, and the color that follows ────────────────────────

const water = '[data-kb-water]';
const waterRound = `var(--kb-icon-duration,${WATER_DURATION}ms)`;
const waterEase = `cubic-bezier(${WATER_CURVE.join(',')})`;
const [tideIn, tideOut] = TIDE;
const MOST_STEPS = 5;

/** The color's three animations at once: how far it has come, its waves, and the paler edge ahead. */
function waterRule(name: 'draw' | 'fill', which: string, level: string, ahead: string, steps: number): string {
  // in steps only the keyframes are others
  if (steps > 1) {
    const names = [`${level}-${steps}`, 'flow', ahead].map((animation) => `kb-icon-${animation}`);
    return `${on(name)}${which}[data-kb-steps="${steps}"]{animation-name:${names.join(',')}}`;
  }
  const round = name === 'draw' ? waterRound : duration('fill');
  const rest = `${delay} ${repeat(name)} both`;
  const animations = [
    `kb-icon-${level} ${round} ${waterEase} ${rest}`,
    `kb-icon-flow ${round} linear ${rest}`,
    `kb-icon-${ahead} ${round} linear ${rest}`,
  ];
  return `${on(name)}${which}{animation:${animations.join(',')}}`;
}

/** Keyframes that take the level from one end to the other between two moments, in `steps` moves. */
function levels(from: number, to: number, start: number, end: number, steps: number): string {
  const level = (share: number) => `{--kb-level:${r3(start + (end - start) * share)}}`;
  return stepsOf(steps)
    .map(([begins, arrives, before, after]) => {
      const at = (share: number) => percent(from + (to - from) * share);
      return at(begins) + level(before) + at(arrives) + level(after);
    })
    .join('');
}

/** A front's rules for icons that fill in `steps` moves (1: in one). */
function frontCss(steps: number): string {
  const suffix = steps > 1 ? `-${steps}` : '';
  const there = (start: number) => levels(0, tideIn, start, 1 - start, steps);
  const back = (start: number) => levels(tideOut, 1, 1 - start, start, steps);
  return [
    // draw: in, once the lines are nearly done
    keyframes('rise' + suffix, `0%{--kb-level:0}${levels(WATER_FROM, 1, 0, 1, steps)}to{--kb-level:1}`),
    // fill: out to the other look and back
    keyframes('tide-full' + suffix, `${there(1)}${back(1)}to{--kb-level:1}`),
    keyframes('tide-empty' + suffix, `${there(0)}${back(0)}to{--kb-level:0}`),
    waterRule('draw', water, 'rise', 'ahead', steps),
    waterRule('fill', '[data-kb-water=full]', 'tide-full', 'ahead-tide', steps),
    waterRule('fill', '[data-kb-water=empty]', 'tide-empty', 'ahead-tide', steps),
  ].join('');
}

const DRAW_CSS = [
  // each line runs from its start, a later part from further back (drawFrom), all in one round, so
  // a loop has no seam
  keyframes('draw', '0%{stroke-dashoffset:var(--kb-from,1.04px)}to{stroke-dashoffset:0px}'),
  `${on('draw')} .kb-p{stroke-dasharray:1 3;animation:${play('draw', 'cubic-bezier(.65,0,.35,1)')}}`,
  // with a fill (water.ts): the lines first, then the water rises and turns them into the filled look
  keyframes('draw-first', `0%{stroke-dashoffset:var(--kb-from,1.04px)}${percent(DRAW_LINES)},to{stroke-dashoffset:0px}`),
  `${on('draw')}${water} .kb-p{animation-name:kb-icon-draw-first;animation-duration:${waterRound}}`,
];

const WATER_CSS = [
  // A front is two numbers on the svg, and its groups read them (the transform fronts.ts gives
  // each): the clipped group goes with the front and the drawing in it is put back by as much,
  // from the same numbers in the same frame. Two animated transforms can't do this: a browser may
  // place each on its own layer, rounded on its own, and the icon shakes.
  '@property --kb-level{syntax:"<number>";inherits:true;initial-value:0}',
  '@property --kb-flow{syntax:"<number>";inherits:true;initial-value:0}',
  '@property --kb-ahead{syntax:"<number>";inherits:true;initial-value:0}',
  // (a registered number has a value even when nothing animates it)
  '[data-kb-water=full]{--kb-level:1}',
  `${water} .kb-ahead{opacity:var(--kb-ahead,0)}`,
  keyframes(
    'ahead',
    `0%,${percent(WATER_FROM)}{--kb-ahead:0}${percent(WATER_FROM + 0.1)},85%{--kb-ahead:${WAVE_AHEAD}}to{--kb-ahead:0}`,
  ),
  keyframes(
    'ahead-tide',
    `0%,${percent(tideIn)},${percent(tideOut)},to{--kb-ahead:0}` +
      `10%,${percent(tideIn - 0.08)},${percent(tideOut + 0.08)},90%{--kb-ahead:${WAVE_AHEAD}}`,
  ),
  // the waves run on under both
  keyframes('flow', 'to{--kb-flow:1}'),
  ...Array.from({ length: MOST_STEPS }, (_, i) => frontCss(i + 1)),
];

// ── The ones that move the whole icon ───────────────────────────────────────

/** An animation of the whole icon: its keyframes, and the rule that plays them. */
const wholeIcon = (name: IconAnimation, easing: string, frames: string) =>
  keyframes(name, frames) + `${on(name)}{animation:${play(name, easing)}}`;

const WHOLE_ICON_CSS = [
  'svg[data-kb-animate]{transform-origin:var(--kb-middle,50% 50%)}',
  wholeIcon('pop', 'ease-out', '0%{transform:scale(.4);opacity:0}60%{transform:scale(1.12);opacity:1}to{transform:none}'),
  wholeIcon('spin', 'linear', 'to{transform:rotate(1turn)}'),
  wholeIcon('pulse', 'ease-in-out', '50%{opacity:.35}'),
  wholeIcon(
    'beat',
    'ease-in-out',
    '0%,40%,to{transform:none}10%{transform:scale(1.22)}20%{transform:scale(1.04)}30%{transform:scale(1.14)}',
  ),
  wholeIcon(
    'bounce',
    'linear',
    // from the ground, so it doesn't jump when a hover starts it
    '0%,to{transform:none;animation-timing-function:cubic-bezier(0,0,.2,1)}' +
      '50%{transform:translateY(-25%);animation-timing-function:cubic-bezier(.8,0,1,1)}',
  ),
  wholeIcon(
    'shake',
    'ease-in-out',
    '0%,50%,to{transform:none}10%,30%{transform:translateX(-10%)}20%,40%{transform:translateX(10%)}',
  ),
  wholeIcon(
    'wiggle',
    'ease-in-out',
    '0%,60%,to{transform:none}10%{transform:rotate(-14deg)}20%{transform:rotate(12deg)}' +
      '30%{transform:rotate(-9deg)}40%{transform:rotate(6deg)}50%{transform:rotate(-2deg)}',
  ),
  wholeIcon('float', 'ease-in-out', '50%{transform:translateY(-12%)}'),
];

// ── ping and sparkle: what is drawn besides the icon ────────────────────────

const AROUND_ICON_CSS = [
  // room for what goes past the box: a turned arrowhead, a copy that grows, stars
  `${on('auto')},${on('ping')},${on('sparkle')}{overflow:visible}`,
  // a copy grows out of the icon and fades
  '.kb-ping{transform-box:view-box;transform-origin:var(--kb-middle,50% 50%);opacity:0}',
  keyframes('ping', '0%{transform:none;opacity:.6}80%,to{transform:scale(1.8);opacity:0}'),
  `${on('ping')} .kb-ping{animation:${play('ping', 'cubic-bezier(0,0,.2,1)')}}`,
  // stars twinkle around it, one after another, while it glows
  '.kb-star{transform-box:fill-box;transform-origin:center;transform:scale(0)}',
  keyframes(
    'twinkle',
    '0%,to{transform:scale(0) rotate(0)}30%{transform:scale(1) rotate(45deg)}60%{transform:scale(0) rotate(90deg)}',
  ),
  `${on('sparkle')} .kb-star{animation:kb-icon-twinkle ${duration('sparkle')} ease-in-out ` +
    `calc(${delay} - var(--kb-i,0) * ${duration('sparkle')} / 3) ${repeat('sparkle')} both}`,
  keyframes('glow', '50%{filter:drop-shadow(0 0 .14em currentColor)}'),
  `${on('sparkle')}{animation:kb-icon-glow ${duration('sparkle')} ease-in-out ${delay} ${repeat('sparkle')} both}`,
];

// ── When it stands still ────────────────────────────────────────────────────

const notSeen = '[data-kb-trigger=in-view]:not([data-kb-seen])';
const notPlaying = [
  // data-kb-over: the button around it is hovered (hover.ts). An svg pasted into a page has only its own :hover
  '[data-kb-trigger=hover]:not(:hover):not([data-kb-over])',
  // a group is a class, or on Expo Web, where a className reaches the page as data-kb, a word in that
  ':where(.group,[data-kb~=group]):not(:hover):not(:focus-within) [data-kb-trigger=group-hover]',
  // the keyboard's focus plays it, a click's doesn't: that one stays after the pointer has left. A browser
  // without :has() skips this line, and the one above still holds
  ':where(.group,[data-kb~=group]):not(:hover):not(:focus-visible):not(:has(:focus-visible)) [data-kb-trigger=group-hover]',
  notSeen,
].join(',');

// ── fill on hover ───────────────────────────────────────────────────────────

const held = `${on('fill')}[data-kb-hold]`;
const holdTime = `calc(${duration('fill')}*${tideIn})`;
/** The steps of a front as an easing: each moves, then waits. */
const stepsEasing = (steps: number) =>
  `linear(${stepsOf(steps).map(([from, to, before, after]) => `${r3(before)} ${percent(from)},${r3(after)} ${percent(to)}`).join(',')})`;

/**
 * Not there and back in one round, but a place to be: it fills while the pointer is there, stays
 * full, and drains when it leaves, from wherever it had got to. So it's a transition, not an
 * animation. The paler edge follows from the level, as on a phone (water.ts).
 */
const HOLD_CSS = [
  `${held}{animation:none!important;--kb-flow:1;transition:--kb-level ${holdTime} ${waterEase} ${delay},--kb-flow ${holdTime} linear ${delay}}`,
  ...Array.from({ length: MOST_STEPS - 1 }, (_, i) => `${held}[data-kb-steps="${i + 2}"]{transition-timing-function:${stepsEasing(i + 2)},linear}`),
  `${held}[data-kb-water=empty]{--kb-level:1}${held}[data-kb-water=full]{--kb-level:0}`,
  `${held}[data-kb-water=empty]:is(${notPlaying}){--kb-level:0;--kb-flow:0;transition-delay:0s}`,
  `${held}[data-kb-water=full]:is(${notPlaying}){--kb-level:1;--kb-flow:0;transition-delay:0s}`,
  `${held} .kb-ahead{opacity:calc(${WAVE_AHEAD}*min(1,5*var(--kb-level)*(1 - var(--kb-level))))}`,
  `@media (prefers-reduced-motion:reduce){${held}{transition:none!important}}`,
];

const STILL_CSS = [
  // a trigger that hasn't fired: no animation, and what draw and pop would bring in stays out
  `:is(${notPlaying}),:is(${notPlaying}) *{animation:none!important}`,
  `${notSeen}:is(${on('draw')}) :is(.kb-p,.kb-water),${notSeen}${on('pop')}{opacity:0}`,
  '@media (prefers-reduced-motion:reduce){[data-kb-animate],[data-kb-animate] *{animation:none!important}}',
];

/**
 * The animations' CSS, for React's `<Icon>` and `<kb-icon>`, which add it to the page once
 * (`ensureMotionCss`). A server-rendered page can put it in its own `<style>` to animate before
 * the script runs. Everything stops for readers who ask for less motion.
 */
export const ICON_MOTION_CSS = [...DRAW_CSS, ...WATER_CSS, ...WHOLE_ICON_CSS, ...AROUND_ICON_CSS, ...HOLD_CSS, ...STILL_CSS].join('');

// ── Adding it to the page ───────────────────────────────────────────────────

const STYLE_ID = 'kb-icon-motion';

function addStyle(doc: Document, id: string, css: () => string): void {
  if (doc.getElementById(id)) return;
  const style = doc.createElement('style');
  style.id = id;
  style.textContent = css();
  (doc.head ?? doc.documentElement).appendChild(style);
}

/** Adds ICON_MOTION_CSS to the document once, and an icon's own motion once for each icon that plays it. */
export function ensureMotionCss(doc: Document, own?: string): void {
  addStyle(doc, STYLE_ID, () => ICON_MOTION_CSS);
  if (own && own in ICON_MOTIONS) addStyle(doc, `kb-own-${own}`, () => iconMotionCss(own as IconName));
}
