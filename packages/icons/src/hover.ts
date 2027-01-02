import { ICON_VARIANTS, type IconVariant } from './drawing';

/** How long an icon takes to change to its `hover` look, in ms, when `duration` doesn't say. */
export const HOVER_DURATION = 250;

/**
 * What a person points at: the button, link or group around the icon. react-native-web's Pressable
 * is a `<div tabindex="0">`, and there a className is in `data-kb`.
 */
const TARGET = 'a,button,summary,label,[role="button"],[role="link"],[role="menuitem"],[role="tab"],[tabindex="0"],.group,[data-kb~="group"]';

/** A `hover` value that is a look, or undefined. */
export const hoverLook = (value: string | null | undefined): IconVariant | undefined =>
  ICON_VARIANTS.find((variant) => variant === value);

const matches = (el: Element, selector: string) => {
  try {
    return el.matches(selector);
  } catch {
    return false; // a selector this browser doesn't know
  }
};

/** Where an icon is on the screen, at its full size: an animation that grows it may just have begun. */
function placeOf(icon: Element) {
  const box = icon.getBoundingClientRect();
  const { width, height } = getComputedStyle(icon);
  const reach = (now: number, full: string) => Math.max(now, parseFloat(full) || 0) / 2;
  const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
  const [w, h] = [reach(box.width, width), reach(box.height, height)];
  return { left: x - w, right: x + w, top: y - h, bottom: y + h };
}

/**
 * Tells `onChange` when the nearest button, link or group around `icon` (the icon itself without
 * one) is pointed at, pressed by a finger, or reached with the keyboard, and when that ends.
 * Returns a function that stops it.
 */
export function watchHover(icon: Element, onChange: (over: boolean) => void): () => void {
  const target = icon.closest(TARGET) ?? icon;
  const page = target.ownerDocument;
  let pointed = false;
  let focused = false;
  let over = false;
  // An svg with nothing around it is what the pointer is on and what moves: a bounce would take it
  // away from the pointer, stop, come back, and start again. So its place is where it was at first.
  const alone = target === icon && icon.localName === 'svg';
  let place: ReturnType<typeof placeOf> | undefined;
  const inPlace = (e: Event) => {
    const { clientX: x, clientY: y, pointerType } = e as PointerEvent;
    return !!place && pointerType === 'mouse' && x >= place.left && x <= place.right && y >= place.top && y <= place.bottom;
  };
  const tell = () => {
    if (over === (pointed || focused)) return;
    over = !over;
    onChange(over);
  };
  // A change replaces the drawing under the pointer, and the button may then never get its
  // pointerleave (Chrome, Safari, a finger that lifts). So while it's pointed at, the page's own
  // events say when that ends.
  const moved = (e: Event) => { if (!e.composedPath().includes(target) && !inPlace(e)) leave(); };
  const lifted = (e: Event) => { if ((e as PointerEvent).pointerType !== 'mouse') leave(); };
  const onPage = [['pointermove', moved], ['pointerup', lifted], ['pointercancel', lifted]] as const;
  // a finger enters when it lands and leaves when it lifts or starts to scroll, so this is its press too
  const enter = () => {
    if (pointed) return;
    pointed = true;
    place = alone ? placeOf(icon) : undefined;
    for (const [type, listener] of onPage) page.addEventListener(type, listener, true);
    page.documentElement.addEventListener('pointerleave', leave);
    tell();
  };
  const unwatchPage = () => {
    for (const [type, listener] of onPage) page.removeEventListener(type, listener, true);
    page.documentElement.removeEventListener('pointerleave', leave);
  };
  const leave = () => {
    pointed = false;
    unwatchPage();
    tell();
  };
  const left = (e: Event) => { if (!inPlace(e)) leave(); };
  const focus = () => { focused = matches(target, ':focus-visible') || !!target.querySelector(':focus-visible'); tell(); };
  const blur = () => { focused = false; tell(); };
  target.addEventListener('pointerenter', enter);
  target.addEventListener('pointerleave', left);
  target.addEventListener('pointercancel', leave);
  target.addEventListener('focusin', focus);
  target.addEventListener('focusout', blur);

  // drawn under a pointer that's already there; not after a tap, where :hover stays on
  const win = page.defaultView;
  if (win?.matchMedia?.('(hover: hover)').matches && matches(target, ':hover')) enter();

  return () => {
    unwatchPage();
    target.removeEventListener('pointerenter', enter);
    target.removeEventListener('pointerleave', left);
    target.removeEventListener('pointercancel', leave);
    target.removeEventListener('focusin', focus);
    target.removeEventListener('focusout', blur);
  };
}
