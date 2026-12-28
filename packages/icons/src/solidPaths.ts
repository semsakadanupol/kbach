import type { IconName } from './paths';

/**
 * Parts drawn another way for solid, by their place in the icon's path. Filling an outline in
 * isn't always enough: a page's fold needs a gap beside it, a bus a windscreen, a truck its cab
 * apart from its box. A part keeps its place and what it stands for, so the icon's own motion
 * moves it all the same. A string here may hold more than one shape. Its job is in solid.ts.
 */
const PAGE = 'M11 2.5H8.5a4 4 0 0 0-4 4v11a4 4 0 0 0 4 4h7a4 4 0 0 0 4-4V11.25H15a4 4 0 0 1-4-4z';
const FOLD = 'M14 3.6v3.9a.75.75 0 0 0 .75.75h3.9z';
const page = { 0: PAGE, 1: FOLD };
const BOX = 'M6 5h5.5A1.5 1.5 0 0 1 13 6.5V17H5a2 2 0 0 1-2-2V8a3 3 0 0 1 3-3z';
const CAB = 'M16 9h1.4c.6 0 1.2.3 1.6.8l1.9 2.6c.2.3.4.7.4 1.1V15a2 2 0 0 1-2 2H16z';

export const SOLID_PATHS: Partial<Record<IconName, Readonly<Record<number, string>>>> = {
  file: page,
  'file-text': page,
  'file-plus': page,
  'file-code': page,
  'file-check': page,
  'file-minus': page,
  'file-x': page,
  'file-search': page,
  'file-chart': page,
  files: {
    0: 'M13.25 2.5H11a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h6.5a3 3 0 0 0 3-3V10H17a3.75 3.75 0 0 1-3.75-3.75z',
    1: 'M16.25 3.6v2.65a.75.75 0 0 0 .75.75h2.65z',
  },
  'sticky-note': {
    0: 'M7 3h10a4 4 0 0 1 4 4v4.25H17.5a6.25 6.25 0 0 0-6.25 6.25V21H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z',
    1: 'M14.25 20.1V17.5a3.25 3.25 0 0 1 3.25-3.25h2.6z',
    3: 'M7.5 12.25h2',
  },
  newspaper: {
    0: 'M6 3.5h6.75a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3z',
    1: 'M18.75 9H19a2 2 0 0 1 2 2v7.25a2.25 2.25 0 0 1-2.25 2.25z',
  },
  mailbox: {
    0: 'M12 6h5.5a4 4 0 0 1 4 4v5.5A1.5 1.5 0 0 1 20 17h-6.5v-7A6 6 0 0 0 12 6z',
    1: 'M6.5 6a4 4 0 0 0-4 4v5.5A1.5 1.5 0 0 0 4 17h6.5v-7a4 4 0 0 0-4-4z',
    2: 'M15.75 12.75v-3h2.75v1.25h-1.25v1.75z',
  },
  clapperboard: {
    0: 'M3.5 12h17v5.5a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3z',
    1: 'M3.35 8.75l-.15-.55A1.9 1.9 0 0 1 4.6 5.85L17.1 2.85a2 2 0 0 1 2.4 1.5l.15.6z',
    2: 'M8 5.05l1.7 2.2',
    3: 'M13 3.85l1.7 2.2',
  },
  // four fingers of one width, 1.5 apart: gaps cut from the outline's leave the middle two thinner
  hand: {
    0: 'M7.5 15.5V5.625a.375.375 0 0 1 .75 0V10a1.5 1.5 0 0 0 3 0V3.125a.375.375 0 0 1 .75 0V10a1.5 1.5 0 0 0 3 0V4.125a.375.375 0 0 1 .75 0V10a1.5 1.5 0 0 0 3 0V6.625a.375.375 0 0 1 .75 0V14.5a7 7 0 0 1-7 7h-.6a6.5 6.5 0 0 1-5.3-2.7L2.95 14.5a.7.7 0 0 1 1.05-.9z',
  },
  // a gap where two parts meet: the can under its lid, the fins beside the body, the back over the seat
  trash: { 2: 'M5.5 9.75l.55 7.65a4 4 0 0 0 4 3.7h3.9a4 4 0 0 0 4-3.7l.55-7.65z', 3: 'M10 12.75v4', 4: 'M14 12.75v4' },
  rocket: {
    0: 'M12 2.5c2.4 2.3 3.75 5.6 3.75 9.4V17h-7.5v-5.1c0-3.8 1.35-7.1 3.75-9.4z',
    1: 'M10.75 9.5a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0-2.5 0',
    2: 'M5.45 14.25v3.75l-.75.6v-2.9a1.5 1.5 0 0 1 .4-1z',
    3: 'M18.55 14.25v3.75l.75.6v-2.9a1.5 1.5 0 0 0-.4-1z',
  },
  chair: { 0: 'M7 9.5V6a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v3.5z', 4: 'M7 6.75h10' },
  pawn: { 0: 'M9.25 5.5a2.75 2.75 0 1 0 5.5 0a2.75 2.75 0 1 0-5.5 0' },
  // the cuff apart from the hand
  'thumbs-up': {
    0: 'M8.25 10.4l2.65-6.2a1.8 1.8 0 0 1 3.3 1.3l-.6 4.5h5a2 2 0 0 1 1.95 2.45l-1.35 6.5a2 2 0 0 1-1.95 1.55h-9z',
    1: 'M4.5 10.5h.75v10H4.5A1.5 1.5 0 0 1 3 19v-7a1.5 1.5 0 0 1 1.5-1.5z',
  },
  'thumbs-down': {
    0: 'M8.25 13.6l2.65 6.2a1.8 1.8 0 0 0 3.3-1.3l-.6-4.5h5a2 2 0 0 0 1.95-2.45l-1.35-6.5a2 2 0 0 0-1.95-1.55h-9z',
    1: 'M4.5 13.5h.75v-10H4.5A1.5 1.5 0 0 0 3 5v7a1.5 1.5 0 0 0 1.5 1.5z',
  },
  // the head with its hole, a thicker shaft, both teeth as one
  key: {
    1: 'M10.4 12.8l9.3-9.3.8.8-9.3 9.3z',
    2: 'M17.25 6.75l2.75 2.75M13.75 10.25l2.5 2.5',
    3: 'M6 17.15a.85.85 0 1 0 1.7 0a.85.85 0 1 0-1.7 0',
  },
  drum: {
    0: 'M3 9.25a9 2.75 0 1 0 18 0a9 2.75 0 1 0-18 0',
    1: 'M3 13.1c1.6 1.6 5 2.5 9 2.5s7.4-.9 9-2.5V17c0 1.95-4 3.5-9 3.5S3 18.95 3 17z',
  },
  'hard-drive': { 1: 'M5.3 10l.95-3.35A3.6 3.6 0 0 1 9.7 4h4.6a3.6 3.6 0 0 1 3.45 2.65L18.7 10z' },
  medal: { 0: 'M5 3.75h3.8l2.4 4.1-3 1.6zM19 3.75h-3.8l-2.4 4.1 3 1.6z' },
  truck: { 0: BOX, 1: CAB },
  ambulance: { 0: BOX, 1: 'M7.9 8.25v4.5', 2: 'M5.65 10.5h4.5', 3: CAB },
  bus: { 1: 'M7.25 6.75h9.5v4h-9.5z' },
  train: { 1: 'M7.75 7h2.75v2.75H7.75z', 2: 'M13.5 7h2.75v2.75H13.5z' },
  school: { 1: 'M4.5 13.25a2 2 0 0 0-2 2V21h2z', 2: 'M19.5 13.25a2 2 0 0 1 2 2V21h-2z' },
  helicopter: { 4: 'M15.5 9.7a5.3 5.3 0 0 1 3.4 2.9h-2.4a1 1 0 0 1-1-1z' },
  popcorn: {
    0: 'M5.45 11.9h13.1l-1.3 7a2.6 2.6 0 0 1-2.55 2.1H9.3a2.6 2.6 0 0 1-2.55-2.1z',
    1: 'M4.9 9.1a2.3 2.3 0 0 1 1.3-3.6 2.95 2.95 0 0 1 5.8-.75 2.95 2.95 0 0 1 5.8.75 2.3 2.3 0 0 1 1.3 3.6z',
    2: 'M10 11.75l.4 9.25',
    3: 'M14 11.75l-.4 9.25',
  },
  lotus: {
    0: 'M12 4.75c2.1 2.5 3 5 3 7.5 0 2.7-1 5.2-3 7-2-1.8-3-4.3-3-7 0-2.5.9-5 3-7.5z',
    1: 'M2 10.5c1.8-.2 3.1.1 4.2.9.2 2.9 1 5.2 2.4 7.4C4.9 18 2.4 15.1 2 10.5z',
    2: 'M22 10.5c-1.8-.2-3.1.1-4.2.9-.2 2.9-1 5.2-2.4 7.4 3.7-.8 6.2-3.7 6.6-8.3z',
  },
  grape: {
    0: 'M4 9.25a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0-3.5 0',
    1: 'M10.25 9.25a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0-3.5 0',
    2: 'M16.5 9.25a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0-3.5 0',
    3: 'M7.15 14.4a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0-3.5 0',
    4: 'M13.35 14.4a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0-3.5 0',
    5: 'M10.25 19.5a1.75 1.75 0 1 0 3.5 0a1.75 1.75 0 1 0-3.5 0',
  },
  // the gap between its halves, then the folds of both
  brain: { 2: 'M12 4.4V19.6', 3: 'M8 9.25c1.1.1 1.75.75 1.85 1.85M16 9.25C14.9 9.35 14.25 10 14.15 11.1', 4: 'M7.25 14.75c.3-1.1 1-1.7 2.1-1.7M16.75 14.75C16.45 13.65 15.75 13.05 14.65 13.05' },
};

/**
 * A small cut that only solid has, for a body that would be a flat blob: a shine, a seam, a
 * pocket. It says what the thing is or which way the light falls, one idea an icon. First the
 * part it lies on, whose motion it follows, then its path: open lines and dots, `SOLID_GAP` wide.
 */
export const SOLID_DETAILS: Partial<Record<IconName, readonly [part: number, d: string]>> = {
  // a shine, up on the left
  heart: [0, 'M6.4 9.75c0-1.3.7-2.1 1.85-2.25'],
  shield: [0, 'M7.5 11.5V9.1q0-.6.6-.75c.8-.2 1.5-.45 2.15-.8'],
  bell: [0, 'M9 9.5c0-1.7.8-2.9 2.25-3.3'],
  'bell-ring': [0, 'M9 9.5c0-1.7.8-2.9 2.25-3.3'],
  siren: [0, 'M9.5 13a2.5 2.5 0 0 1 2.5-2.5'],
  cloud: [0, 'M9 10.1a3.3 3.3 0 0 1 2.6-2.1'],
  'cloud-rain': [0, 'M9 7.6a3.3 3.3 0 0 1 2.6-2.1'],
  'cloud-snow': [0, 'M9 7.6a3.3 3.3 0 0 1 2.6-2.1'],
  'cloud-fog': [0, 'M9 6.6a3.3 3.3 0 0 1 2.6-2.1'],
  umbrella: [0, 'M6.6 8.9c.8-1.2 1.9-2 3.2-2.4'],
  apple: [0, 'M6.75 12.75c0-1.5.7-2.5 2-2.7'],
  cherry: [1, 'M15.1 16.1c.1-.9.6-1.4 1.5-1.5'],
  trophy: [0, 'M10.25 6.5v2.75'],
  pill: [0, 'M12.6 7.75l1.4-1.4'],
  candle: [0, 'M10.75 14v3'],
  wine: [0, 'M9.4 10.2c.4.7 1 1.2 1.8 1.4'],
  // the thing's own
  moon: [0, 'M8.25 12.25h.01M11.75 16.75h.01'],
  'moon-star': [0, 'M8.25 12.25h.01M11.75 16.75h.01'],
  planet: [0, 'M9.75 10h.01M13 13.75h.01'],
  message: [0, 'M8.5 10.5c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8'],
  folder: [0, 'M7 15.75h4'],
  bookmark: [0, 'M9.75 7.25h4.5'],
  shirt: [0, 'M13 11.5h2'],
  crown: [0, 'M8.75 14h.01M12 14h.01M15.25 14h.01'],
  'chef-hat': [0, 'M10.25 11.5v2.5M13.75 11.5v2.5'],
  coffee: [0, 'M8 12.5v2.25'],
  soup: [0, 'M7 14.5c.5 1 1.2 1.8 2.1 2.3'],
  cart: [0, 'M10.5 10v2.75M14.25 10v2.75'],
  mic: [0, 'M11 6.5h2M11 9.5h2'],
  video: [0, 'M6 9.25h.01'],
  lamp: [0, 'M9.6 6.25l-1.1 3.25'],
  'potted-plant': [0, 'M10 17.5h4'],
  bathtub: [0, 'M6 14.75c.3 1 1 1.7 2 1.9'],
  sofa: [0, 'M12 6.25v2.5'],
  star: [0, 'M11.6 7.4l-1 2.1q-.3.6-.9.7l-1.6.25'],
};
