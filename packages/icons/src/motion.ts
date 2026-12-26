import type { IconName } from './paths';
import { hasFill, ICON_EFFECTS, WATER_FLOW, WATER_RISE, WAVE_AHEAD, type IconEffect, type IconNode, type IconVariant } from './plan';
import { ALL, ownFrames, r3 } from './own';
import { ICON_MOTIONS } from './motions';

/** The animations, the same on the web and on a phone. */
export const ICON_ANIMATIONS = ['auto', 'draw', 'fill', 'pop', 'sparkle', 'spin', 'pulse', 'beat', 'bounce', 'shake', 'wiggle', 'float', 'ping'] as const;
export type IconAnimation = (typeof ICON_ANIMATIONS)[number];

/**
 * When an animation plays, on the web: always, while the icon is hovered, while an ancestor with
 * the `group` class is hovered or holds the focus, or once it scrolls into view. On a phone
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

/** Whether an icon's `draw` brings water: a look with a fill, and an icon with something to fill. */
export const drawsWater = (name: string, variant?: IconVariant) => variant === 'duotone' || (variant === 'solid' && hasFill(name));

/** One round of an icon's animation when no duration is given, in ms. */
export function roundOf(animate: IconAnimation, name: string, variant?: IconVariant): number {
  if (animate === 'auto') return ICON_MOTIONS[name as IconName]?.duration ?? ANIMATION_DEFAULTS.auto.duration;
  return animate === 'draw' && drawsWater(name, variant) ? WATER_DURATION : ANIMATION_DEFAULTS[animate].duration;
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

const ms = (v: number) => v + 'ms';

/** The CSS variables a web icon carries for its options (`motion.ts`'s rules read them). */
export function motionVars({ repeat, duration, delay }: MotionOptions): Record<string, string> {
  const vars: Record<string, string> = {};
  if (repeat !== undefined) vars['--kb-icon-repeat'] = repeat === true ? 'infinite' : repeat === false ? '1' : String(repeat);
  if (duration !== undefined) vars['--kb-icon-duration'] = ms(duration);
  if (delay !== undefined) vars['--kb-icon-delay'] = ms(delay);
  return vars;
}

/** A node's class and its place, for the rules below (only when the icon animates). `count` is how many parts the icon has. */
export function roleAttrs(node: IconNode, animate: IconAnimation | undefined, count: number): { class?: string; style?: Record<string, string>; pathLength?: number } {
  if (!node.role) return {};
  if (node.role === 'ping') return { class: 'kb-ping' };
  if (node.role === 'star') return { class: 'kb-star', style: { '--kb-i': String(node.index ?? 0) } };
  if (!animate) return {};
  if (['water', 'unwater', 'ahead'].includes(node.role)) return { class: 'kb-' + node.role };
  if (animate === 'auto') {
    if (node.role === 'all') return { class: ownClass(ALL) };
    return { class: ownClass(node.index ?? 0), ...(node.role === 'stroke' || node.role === 'cut' ? { pathLength: 1 } : {}) };
  }
  if (animate !== 'draw' || node.role !== 'stroke') return {};
  return { class: 'kb-p', style: { '--kb-from': r3(drawFrom(node.index ?? 0, count)) + 'px' }, pathLength: 1 };
}

const ownClass = (part: number) => (part === ALL ? 'kb-all' : 'kb-i' + part);

/** The CSS of one icon's own motion (`animate="auto"`), from its recipe. A server-rendered page can add it to its `<style>` with ICON_MOTION_CSS. */
export function iconMotionCss(name: IconName): string {
  const recipe = ICON_MOTIONS[name];
  if (!recipe) return '';
  return ownFrames(name, recipe)
    .map(({ part, about: [x, y], times, transform, opacity, dash }) => {
      // it turns about a transform-origin, not by distances of its own: on a zoomed page Safari
      // zooms the distances in an svg's transform again, so they must stay small
      const id = `kb-own-${name}-${part === ALL ? 'all' : part}`;
      const at = times.map((_, k) =>
        [
          transform && `transform:${transform[k]}`,
          opacity && `opacity:${r3(opacity[k])}`,
          dash && `stroke-dashoffset:${r3(dash[k])}px`,
        ].filter(Boolean).join(';'),
      );
      // a frame like both its neighbours says nothing
      const frames = times.flatMap((t, k) => (k && k < times.length - 1 && at[k] === at[k - 1] && at[k] === at[k + 1] ? [] : [`${r3(t * 100)}%{${at[k]}}`]));
      return (
        `@keyframes ${id}{${frames.join('')}}` +
        `[data-kb-own=${name}] .${ownClass(part)}{${dash ? 'stroke-dasharray:1 3;' : ''}${transform ? `transform-origin:${r3(x)}px ${r3(y)}px;` : ''}` +
        `animation:${id} var(--kb-icon-duration,${recipe.duration}ms) linear ${delay} var(--kb-icon-repeat,infinite) both}`
      );
    })
    .join('');
}

const v = (name: IconAnimation, part: 'duration' | 'repeat') =>
  part === 'duration'
    ? `var(--kb-icon-duration,${ANIMATION_DEFAULTS[name].duration}ms)`
    : `var(--kb-icon-repeat,${ANIMATION_DEFAULTS[name].loop ? 'infinite' : 1})`;
const delay = 'var(--kb-icon-delay,0s)';
const on = (name: IconAnimation) => `[data-kb-animate=${name}]`;
const timing = (name: IconAnimation, easing: string) => `${v(name, 'duration')} ${easing} ${delay} ${v(name, 'repeat')} both`;

const DRAW_EASE = 'cubic-bezier(.65,0,.35,1)';
const WATER_EASE = `cubic-bezier(${WATER_CURVE.join(',')})`;
const pc = (n: number) => r3(n * 100) + '%';
const water = '[data-kb-water]';
const waterTime = `var(--kb-icon-duration,${WATER_DURATION}ms)`;
const notPlaying =
  '[data-kb-trigger=hover]:not(:hover),' +
  // a group is a class, or on Expo Web, where a className reaches the page as data-kb, a word in that
  ':where(.group,[data-kb~=group]):not(:hover):not(:focus-within) [data-kb-trigger=group-hover],' +
  '[data-kb-trigger=in-view]:not([data-kb-seen])';

/**
 * The animations' CSS, for React's `<Icon>` and `<kb-icon>`, which add it to the page once
 * (`ensureMotionCss`). A server-rendered page can put it in its own `<style>` to animate before
 * the script runs. Everything stops for readers who ask for less motion.
 */
export const ICON_MOTION_CSS = [
  // draw: each line runs from its start, a later part from further back (drawFrom), all in one round, so a loop has no seam
  '@keyframes kb-icon-draw{0%{stroke-dashoffset:var(--kb-from,1.04px)}to{stroke-dashoffset:0px}}',
  `${on('draw')} .kb-p{stroke-dasharray:1 3;animation:kb-icon-draw ${timing('draw', DRAW_EASE)}}`,
  // with a fill (plan.ts's waterPlan): the lines first, then the water rises and turns them into the filled look
  `@keyframes kb-icon-draw-first{0%{stroke-dashoffset:var(--kb-from,1.04px)}${pc(DRAW_LINES)},to{stroke-dashoffset:0px}}`,
  `${on('draw')}${water} .kb-p{animation-name:kb-icon-draw-first;animation-duration:${waterTime}}`,
  // The water is three numbers on the svg, and its groups read them: the edge's group moves by
  // (x, y) and the drawing in it by (-x, -y), from the same numbers in the same frame. Two
  // animated transforms can't do this: a browser may place each on its own layer, rounded on its own, and the icon shakes.
  '@property --kb-x{syntax:"<length>";inherits:true;initial-value:0px}',
  '@property --kb-y{syntax:"<length>";inherits:true;initial-value:0px}',
  '@property --kb-ahead{syntax:"<number>";inherits:true;initial-value:0}',
  `${water} .kb-water{transform:translate(var(--kb-x,0px),var(--kb-y,0px))}`,
  `${water} .kb-unwater{transform:translate(calc(-1*var(--kb-x,0px)),calc(-1*var(--kb-y,0px)))}`,
  `${water} .kb-ahead{opacity:var(--kb-ahead,0)}`,
  `@keyframes kb-icon-rise{0%,${pc(WATER_FROM)}{--kb-y:${WATER_RISE}px}to{--kb-y:0px}}`,
  `@keyframes kb-icon-ahead{0%,${pc(WATER_FROM)}{--kb-ahead:0}${pc(WATER_FROM + 0.1)},85%{--kb-ahead:${WAVE_AHEAD}}to{--kb-ahead:0}}`,
  // fill: out to the other look and back. From full it falls first, from empty it rises
  ...([['full', WATER_RISE], ['empty', -WATER_RISE]] as const).map(([rest, by]) => `@keyframes kb-icon-tide-${rest}{0%,to{--kb-y:0px}${pc(TIDE[0])},${pc(TIDE[1])}{--kb-y:${by}px}}`),
  `@keyframes kb-icon-ahead-tide{0%,${pc(TIDE[0])},${pc(TIDE[1])},to{--kb-ahead:0}10%,${pc(TIDE[0] - 0.08)},${pc(TIDE[1] + 0.08)},90%{--kb-ahead:${WAVE_AHEAD}}}`,
  // the waves run on under both
  `@keyframes kb-icon-flow{0%{--kb-x:0px}to{--kb-x:-${WATER_FLOW}px}}`,
  ...([['draw', water, 'rise', 'ahead'], ['fill', '[data-kb-water=full]', 'tide-full', 'ahead-tide'], ['fill', '[data-kb-water=empty]', 'tide-empty', 'ahead-tide']] as const).map(([name, which, level, ahead]) => {
    const time = name === 'draw' ? waterTime : v('fill', 'duration');
    const rest = `${delay} ${v(name, 'repeat')} both`;
    return `${on(name)}${which}{animation:kb-icon-${level} ${time} ${WATER_EASE} ${rest},kb-icon-flow ${time} linear ${rest},kb-icon-${ahead} ${time} linear ${rest}}`;
  }),
  // the ones that move the whole icon
  'svg[data-kb-animate]{transform-origin:50% 50%}',
  '@keyframes kb-icon-pop{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.12);opacity:1}to{transform:none}}',
  `${on('pop')}{animation:kb-icon-pop ${timing('pop', 'ease-out')}}`,
  '@keyframes kb-icon-spin{to{transform:rotate(1turn)}}',
  `${on('spin')}{animation:kb-icon-spin ${timing('spin', 'linear')}}`,
  '@keyframes kb-icon-pulse{50%{opacity:.35}}',
  `${on('pulse')}{animation:kb-icon-pulse ${timing('pulse', 'ease-in-out')}}`,
  '@keyframes kb-icon-beat{0%,40%,to{transform:none}10%{transform:scale(1.22)}20%{transform:scale(1.04)}30%{transform:scale(1.14)}}',
  `${on('beat')}{animation:kb-icon-beat ${timing('beat', 'ease-in-out')}}`,
  '@keyframes kb-icon-bounce{0%,to{transform:translateY(-25%);animation-timing-function:cubic-bezier(.8,0,1,1)}50%{transform:none;animation-timing-function:cubic-bezier(0,0,.2,1)}}',
  `${on('bounce')}{animation:kb-icon-bounce ${timing('bounce', 'linear')}}`,
  '@keyframes kb-icon-shake{0%,50%,to{transform:none}10%,30%{transform:translateX(-10%)}20%,40%{transform:translateX(10%)}}',
  `${on('shake')}{animation:kb-icon-shake ${timing('shake', 'ease-in-out')}}`,
  '@keyframes kb-icon-wiggle{0%,60%,to{transform:none}10%{transform:rotate(-14deg)}20%{transform:rotate(12deg)}30%{transform:rotate(-9deg)}40%{transform:rotate(6deg)}50%{transform:rotate(-2deg)}}',
  `${on('wiggle')}{animation:kb-icon-wiggle ${timing('wiggle', 'ease-in-out')}}`,
  '@keyframes kb-icon-float{50%{transform:translateY(-12%)}}',
  `${on('float')}{animation:kb-icon-float ${timing('float', 'ease-in-out')}}`,
  // room for what goes past the box: a turned arrowhead, a copy that grows, stars
  `${on('auto')},${on('ping')},${on('sparkle')}{overflow:visible}`,
  // ping: a copy grows out of the icon and fades
  '.kb-ping{transform-box:view-box;transform-origin:50% 50%;opacity:0}',
  '@keyframes kb-icon-ping{0%{transform:none;opacity:.6}80%,to{transform:scale(1.8);opacity:0}}',
  `${on('ping')} .kb-ping{animation:kb-icon-ping ${timing('ping', 'cubic-bezier(0,0,.2,1)')}}`,
  // sparkle: stars twinkle around it, one after another, while it glows
  '.kb-star{transform-box:fill-box;transform-origin:center;transform:scale(0)}',
  '@keyframes kb-icon-twinkle{0%,to{transform:scale(0) rotate(0)}30%{transform:scale(1) rotate(45deg)}60%{transform:scale(0) rotate(90deg)}}',
  `${on('sparkle')} .kb-star{animation:kb-icon-twinkle ${v('sparkle', 'duration')} ease-in-out calc(${delay} - var(--kb-i,0) * ${v('sparkle', 'duration')} / 3) ${v('sparkle', 'repeat')} both}`,
  '@keyframes kb-icon-glow{50%{filter:drop-shadow(0 0 .14em currentColor)}}',
  `${on('sparkle')}{animation:kb-icon-glow ${timing('sparkle', 'ease-in-out')}}`,
  // a trigger that hasn't fired: no animation, and what draw and pop would bring in stays out
  `:is(${notPlaying}),:is(${notPlaying}) *{animation:none!important}`,
  `[data-kb-trigger=in-view]:not([data-kb-seen]):is(${on('draw')}) :is(.kb-p,.kb-water),[data-kb-trigger=in-view]:not([data-kb-seen])${on('pop')}{opacity:0}`,
  '@media (prefers-reduced-motion:reduce){[data-kb-animate],[data-kb-animate] *{animation:none!important}}',
].join('');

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

/** The svg's data attributes that only one animation needs: whose own motion it plays, and where its water rests. */
export function motionData(animate: IconAnimation | undefined, name: string, variant?: IconVariant): Record<string, string> {
  if (animate === 'auto') return { 'data-kb-own': name };
  if (animate === 'fill') return { 'data-kb-water': variant === 'solid' ? 'full' : 'empty' };
  return animate === 'draw' && drawsWater(name, variant) ? { 'data-kb-water': 'full' } : {};
}
