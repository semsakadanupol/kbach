import { createElement, useEffect, useId, useInsertionEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { animationOf, effectOf, type IconAnimation, type IconTrigger, type MotionOptions } from './motion';
import { ensureMotionCss, motionData, motionVars, roleAttrs } from './motionCss';
import { MorphPlayer } from './morphDom';
import { ICON_STROKE, iconParts, type IconNode, type IconVariant } from './drawing';
import { HOVER_DURATION, hoverLook, watchHover } from './hover';
import { iconPlan, reactName } from './plan';

/** What both web `<Icon>`s (react.tsx, native.web.tsx) can ask for beyond the svg's own props. */
export type DomIconOptions = MotionOptions & {
  name: string;
  variant?: IconVariant;
  hover?: IconVariant;
  tone?: string;
  animate?: IconAnimation | boolean;
  trigger?: IconTrigger;
  morph?: boolean;
  title?: string;
};

function toReact(nodes: IconNode[], animate: IconAnimation | undefined, count: number): ReactNode[] {
  return nodes.map((node, k) => {
    const props: Record<string, unknown> = { key: k };
    for (const [name, value] of Object.entries(node.attrs)) props[reactName(name)] = value;
    const extra = roleAttrs(node, animate, count);
    if (extra.class) props.className = extra.class;
    if (extra.style) props.style = extra.style;
    if (extra.pathLength) props.pathLength = extra.pathLength;
    return createElement(node.tag, props, node.children ? toReact(node.children, animate, count) : undefined);
  });
}

// React warns about a layout effect on the server, where it does nothing
const useBrowserLayoutEffect = typeof document === 'undefined' ? useEffect : useLayoutEffect;

const never = () => () => {};
/** False on the server and while the page hydrates, true after: React renders again then. */
const useHydrated = () => useSyncExternalStore(never, () => true, () => false);

/** A short hash of a string, in letters and digits (safe inside url(#…)). */
function hash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/**
 * One icon as an inline `<svg>`, from the shared plan (plan.ts). `svg` is the element's own props
 * (`className`, `width`, `data-*`), put on after the defaults so they win.
 *
 * Hooks: `useId` for the masks' ids (solid and the "-off" icons need masks, and two masks with
 * one id would break each other), `useInsertionEffect` to add the animations' CSS once, an
 * IntersectionObserver for `trigger="in-view"`, listeners on the button around it for `hover` and `trigger="hover"`, and a
 * layout effect for `morph`, so the change's first frame is on screen before the new icon could flash.
 *
 * The ids are useId's only once the page has hydrated. On the server and in the render that
 * hydrates, they come from what the icon draws: useId matches across the two only when the
 * component trees above match, and a framework's server tree can differ (Expo Router's does),
 * which made every mask id a hydration mismatch. Two icons alike share that first id, which
 * is harmless, since their masks are alike too, until the render after hydration.
 */
export function DomIcon({ o, svg }: { o: DomIconOptions; svg: Record<string, unknown> }) {
  const uid = useId();
  const hydrated = useHydrated();
  const { trigger, name, tone } = o;
  const animate = animationOf(o.animate);
  const hover = hoverLook(o.hover);
  const playsOnHover = !!animate && trigger === 'hover';
  const [over, setOver] = useState(false);
  const variant = (over && hover) || o.variant || 'outline';
  // a hover look always grows out of the other one
  const morph = o.morph || !!hover;
  const duration = o.duration ?? (hover && !o.morph ? HOVER_DURATION : undefined);
  const effect = effectOf(animate);
  const id = hydrated
    ? 'kb' + uid.replace(/[^a-zA-Z0-9]/g, '')
    : 'kbs' + hash([name, o.variant, o.tone, effect].join('|'));
  const ref = useRef<SVGSVGElement>(null);
  const [seen, setSeen] = useState(false);

  useInsertionEffect(() => {
    if (animate) ensureMotionCss(document, animate === 'auto' ? name : undefined);
  }, [animate, name]);

  const player = useRef<MorphPlayer | null>(null);
  useBrowserLayoutEffect(() => {
    const look = { name, variant, tone };
    if (!morph) {
      player.current?.stop();
      player.current = null;
    } else if (!player.current) player.current = new MorphPlayer('kbm' + uid.replace(/[^a-zA-Z0-9]/g, ''), look);
    else if (ref.current) player.current.change(ref.current, look, duration);
    // (a new duration alone changes nothing on screen)
  }, [morph, name, variant, tone]);
  useEffect(() => () => player.current?.stop(), []);

  useEffect(() => {
    if ((!hover && !playsOnHover) || !ref.current) return;
    const stop = watchHover(ref.current, setOver);
    return () => {
      stop();
      setOver(false);
    };
  }, [!hover && !playsOnHover]);

  useEffect(() => {
    if (!animate || trigger !== 'in-view' || seen || !ref.current) return;
    if (typeof IntersectionObserver !== 'function') {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [animate, trigger, seen]);

  const nodes = iconPlan(o.name, {
    id,
    variant,
    tone,
    effect,
  });
  if (!nodes) return null;

  const drawn = toReact(nodes, animate, iconParts(o.name)?.length ?? 1);
  const { style, ...rest } = svg;
  const motion = animate
    ? {
        'data-kb-animate': animate,
        'data-kb-trigger': trigger && trigger !== 'always' ? trigger : undefined,
        ...motionData(animate, name, variant, o),
        'data-kb-over': playsOnHover && over ? '' : undefined,
        'data-kb-seen': trigger === 'in-view' && seen ? '' : undefined,
      }
    : {};
  const vars = animate ? motionVars(o, animate, name) : {};
  const css = { ...vars, ...(style as object | undefined) };
  return createElement(
    'svg',
    {
      ref,
      // no xmlns: an <svg> inside HTML is SVG without it; only a .svg file of its own needs one
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      focusable: 'false',
      ...(o.title ? { role: 'img' } : { 'aria-hidden': true }),
      ...motion,
      ...rest,
      // after the caller's props: the set has one width
      strokeWidth: ICON_STROKE,
      style: Object.keys(css).length ? css : undefined,
    },
    o.title ? createElement('title', null, o.title) : null,
    ...(morph ? [createElement('g', { key: 'now', 'data-kb-now': '', ...(hover ? { pointerEvents: 'none' } : {}) }, ...drawn)] : drawn),
  );
}
