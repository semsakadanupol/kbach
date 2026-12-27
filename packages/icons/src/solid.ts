import type { IconName } from './paths';

/**
 * Solid is made from the outline: geometry.ts's `solidJobs` gives each part a job from its shape
 * and what it touches, and plan.ts draws the jobs. This list is only for what geometry can't tell
 * (which part is in front, a page from a lens). One letter a part, as SOLID_JOBS explains; `.`
 * keeps the automatic one. Read by `npm run meta` and the tests; nothing that ships imports it.
 */
export const SOLID_OVERRIDES: Partial<Record<IconName, string>> = {
  // rings that are the icon: filled, a lens or a wheel is a blob. All lines, so bolder ones
  search: 'LL',
  'zoom-in': 'LLLL',
  'zoom-out': 'LLL',
  key: 'LLLL',
  scissors: 'LLLL',
  crosshair: 'LLLLL',
  bike: 'LLLLLLLL',
  'at-sign': 'LL',
  infinity: 'LL',
  bold: 'LL',
  // known by the lines across them: filled, they fall into pieces. Small lines (N) keep the
  // outline's weight, or the gaps between them close up
  ban: 'LL',
  tv: 'LLLLL',
  film: 'LLLNNNNN',
  clapperboard: 'LLNN',
  // the numbers at the outline's weight: bolder, they blur
  'list-ordered': 'LLLNNN',
  // off is an empty track
  'toggle-off': 'LF',
  // holes, though big enough for a ring
  settings: '.H',
  eye: '.H',
  'eye-off': '.H.',
  compass: '.H',
  flame: '.H',
  // pages, glass and a person, left clear
  printer: 'W.W.',
  car: '.WW..',
  'user-circle': '.HW',
  // the part in front
  laptop: '.P',
  watch: 'P.....',
  award: 'P..',
  truck: '.D..',
  newspaper: 'PF...',
  send: '.D',
  // too many cuts for a small icon
  hourglass: '.....O',
  coins: '..N',
  tent: '.H',
  'ice-cream': '.P.',
  beer: '..P..',
  sofa: 'P...',
};
