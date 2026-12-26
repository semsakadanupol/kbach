import type { IconName } from './paths';

/**
 * Where `classify()` (geometry.ts) can't tell what a part is: the whole kinds string for that
 * icon, one letter a part (b body, h hole, c cut, l line, s separate line, p separate piece).
 * Read by `npm run meta` and the tests; nothing that ships imports it.
 *
 * Most are open arcs that close into a shape (a person's shoulders: b), parts that sit on top
 * of another and need a gap to be seen (a lid, a wheel: p), and the slash of an "-off" icon (s).
 */
export const KIND_OVERRIDES: Partial<Record<IconName, string>> = {
  // shoulders and the like: open, but they close into a shape
  user: 'bb',
  users: 'bbll',
  'user-plus': 'bbll',
  'user-check': 'bbl',
  'user-minus': 'bbl',
  trash: 'llbcc',
  flag: 'lb',
  video: 'bb',
  watch: 'bbbccl',
  hourglass: 'llbbcc',
  // doorways: open below, and left clear by the tint
  building: 'blcccccchl',
  home: 'bh',
  pin: 'llb',
  // the stem, then the veins inside
  leaf: 'bcl',
  tree: 'bccl',
  laptop: 'bb',
  cake: 'blcllllll',
  bug: 'bbcllllll',
  // the hull, its window, the fins, the fire
  rocket: 'bhbbl',
  // the person is left clear
  'user-circle': 'bhh',
  // the holes are holes, not lines
  tag: 'bh',
  palette: 'bhhh',
  // the medal, its ribbon, its ring
  award: 'bbh',

  // a piece on top of another, with a gap around it
  clipboard: 'bpcc',
  'folder-open': 'bp',
  archive: 'pbc',
  printer: 'bbpc',
  database: 'pbc',
  store: 'bph',
  truck: 'bcpp',
  gift: 'pbcbb',
  car: 'bhhpp',
  'graduation-cap': 'pbl',

  // the slash of an "-off" icon
  'bell-off': 'bls',
  'mic-off': 'blls',
  'video-off': 'bbs',
  'wifi-off': 'lllls',
  'cloud-off': 'bs',
  'eye-off': 'bhs',

  // a line drawing: filling it would only blur it
  command: 'l',
  // the anchor's ring stays a ring, not a dot
  anchor: 'llllll',
  coins: 'bps',
  'cloud-lightning': 'bs',
  rainbow: 'lll',
  waves: 'lll',
  sailboat: 'blbb',
  tent: 'bh',
  bed: 'llbbl',
  'ice-cream': 'bbc',
  beer: 'blbcc',
  stethoscope: 'llb',
  flask: 'blc',
  atom: 'lll',
};
