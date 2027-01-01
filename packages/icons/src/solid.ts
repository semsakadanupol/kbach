import type { IconName } from './paths';

/**
 * Solid is made from the outline: geometry.ts's `solidJobs` gives each part a job from its shape
 * and what it touches, and solidPlan.ts draws the jobs. This list is only for what geometry can't tell
 * (which part is in front, a page from a lens). One letter a part, as SOLID_JOBS explains; `.`
 * keeps the automatic one. Read by `npm run meta` and the tests; nothing that ships imports it.
 */
export const SOLID_OVERRIDES: Partial<Record<IconName, string>> = {
  // rings that are the icon: filled, a lens or a wheel is a blob. All lines, so bolder ones
  search: 'LL',
  'zoom-in': 'LLLL',
  'zoom-out': 'LLL',
  scissors: 'LLLL',
  crosshair: 'LLLLL',
  bike: 'LLLLLLLL',
  'at-sign': 'LL',
  infinity: 'LL',
  bold: 'LL',
  // known by the lines inside them: filled, the shape falls into slices. A middle that is a thing
  // of its own (a knob, a hub, a ball's patch) is filled
  'toggle-off': 'LF',
  target: 'LLF',
  'steering-wheel': 'LFLLL',
  'soccer-ball': 'LFLLLLL',
  globe: 'LLL',
  basketball: 'LLLLL',
  'tennis-ball': 'LLL',
  'life-buoy': 'LLLLLL',
  aperture: 'LLLLLLL',
  'chart-donut': 'LLLLL',
  citrus: 'LLLLLLL',
  gem: 'LLL',
  kite: 'LLLL',
  'hot-air-balloon': 'LLLFLL',
  // the body in front of its wings
  butterfly: 'FFSL',
  // the black keys filled: cut out of a filled piano they're forks
  piano: 'LFFLL',
  film: 'LLLLLLLL',
  map: 'LLL',
  cassette: 'LFFLL',
  // known by the lines across them: filled, they fall into pieces. Small lines (N) keep the
  // outline's weight, or the gaps between them close up
  ban: 'LL',
  // the numbers at the outline's weight: bolder, they blur
  'list-ordered': 'LLLNNN',
  // holes, though big enough for a ring
  compass: '.H',
  flame: '.H',
  // pages, glass and a person, left clear
  printer: 'W.W.',
  car: '.WW..',
  'user-circle': '.HW',
  // the part in front
  watch: 'P.....',
  award: 'P.E',
  send: '.D',
  // too many cuts for a small icon
  hourglass: '.....O',
  coins: '..N',
  tent: '.H',
  'ice-cream': '.P.',
  beer: '..P..',
  sofa: 'P...',
  // a small lens, still a ring
  // filled, the grapes run into one
  // the part in front, and lines that would cut it to pieces
  paintbrush: 'FPF',
  'fast-forward': 'FP',
  rewind: 'FP',
  'hard-hat': '.NNP',
  cap: 'F.PO',
  'remote-control': '.E....',
  hammer: 'PF',
  // parts drawn again in solidPaths.ts, and open shapes that fill: a petal, an ear, a handle
  file: 'FF',
  'file-text': 'FF..',
  'file-plus': 'FF..',
  'file-code': 'FF..',
  'file-check': 'FF.',
  'file-minus': 'FF.',
  'file-x': 'FF..',
  'file-chart': 'FF...',
  'file-search': 'FFEN',
  files: 'FF.',
  'sticky-note': 'FF..',
  newspaper: 'FFHNN',
  key: 'FFLH',
  'hard-drive': 'FF..',
  medal: 'FPN',
  truck: 'FFPP',
  ambulance: 'FNNFPP',
  school: 'FFFLHH',
  popcorn: 'FFDD',
  dog: 'PFFNNH',
  pawn: 'FFLOOP',
  stamp: 'FPL',
  lotus: 'FFFOO',
  lighthouse: 'FFLDLLL',
  drum: 'LFNNLL',
  brain: 'FFDNNO',
  bitcoin: 'LLLLLLLL',
  barcode: 'LNNNNL',
  axe: 'FF',
  candy: 'PFFO',
  mailbox: 'FFNLN',
  soda: 'FLLO',
  bucket: 'FLO',
  hand: 'FOOO',
  'thumbs-up': 'FF',
  'thumbs-down': 'FF',
  siren: '.PLLL',
  toilet: '.P.',
  sneaker: '.P..',
  mushroom: 'PF...',
  'rice-bowl': 'PF..O',
  eyedropper: 'FSF',
  temple: '...P.O',
  'cash-register': 'FP..NNN.',
  flower: '.E',
};
