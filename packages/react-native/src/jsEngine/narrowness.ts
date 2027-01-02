/**
 * How narrow a class is: `pl-8` (one side) is narrower than `px-4` (two). The narrower one wins when
 * an element has both. A copy of core-engine/src/narrowness.rs, without what native doesn't draw.
 */
import type { ParsedClass } from './parser';

const PLAIN = 2;
const AXIS = PLAIN + 1;
const SIDE = PLAIN + 2;
/** Above every narrowness. */
export const LIMIT = 10;

const words = (list: string, reach: number) => list.split(' ').map((utility) => [utility, reach] as const);
const REACH = new Map<string, number>([
  ...words('truncate line-clamp sr-only not-sr-only container', 0),
  ...words('px py mx my inset-x inset-y border-x border-y gap-x gap-y overflow-x overflow-y', AXIS),
  ...words('rounded-t rounded-r rounded-b rounded-l rounded-s rounded-e', AXIS),
  ...words('translate-x translate-y translate-z scale-x scale-y scale-z skew-x skew-y', AXIS),
  ...words('w h grow shrink basis leading justify-items justify-self content', AXIS),
  ...words('pt pr pb pl ps pe pbs pbe mt mr mb ml ms me mbs mbe', SIDE),
  ...words('top right bottom left start end inset-s inset-e inset-bs inset-be', SIDE),
  ...words('border-t border-r border-b border-l border-s border-e border-bs border-be', SIDE),
  ...words('rounded-tl rounded-tr rounded-br rounded-bl rounded-ss rounded-se rounded-ee rounded-es', SIDE),
]);

const BORDER = /^border(-[xytrblse]|-bs|-be)?$/;
const BORDER_STYLE = /^(solid|dashed|dotted|double|hidden|none)$/;

export function narrowness({ utility, value, isArbitrary }: ParsedClass): number {
  const reach = REACH.get(utility) ?? (/^(items|justify|content|self)-/.test(utility) ? AXIS : PLAIN);
  // `border-2` also writes a solid style, so a style comes after every width
  const isStyle = !isArbitrary && value !== null && BORDER.test(utility) && BORDER_STYLE.test(value);
  return isStyle ? reach + 3 : reach;
}
