import { bloom, closeIn, fan, frontOf, go, open, type Fill, type Front } from './fronts';
import type { IconName } from './paths';

/**
 * How each icon fills, by what it is: a battery charges in steps, a star grows out as a star, a
 * gauge sweeps round, an arrow fills the way it points, and only what holds a liquid gets water.
 * Places are on the 24 grid. Every icon is in one row (fills.test.ts).
 */
const ROWS: readonly (readonly [Fill, string])[] = [
  // ── One way: toward (x, y) ──
  // pointed: what points or flies
  [go(1, 0, 'point'), 'arrow-right chevron-right log-in log-out play skip-forward signpost'],
  [go(-1, 0, 'point'), 'arrow-left chevron-left reply backspace skip-back corner-up-left'],
  [go(0, -1, 'point'), 'arrow-up chevron-up upload cloud-upload mail-open plane temple airplay screen-share'],
  [go(0, 1, 'point'), 'arrow-down chevron-down download cloud-download mail sort necktie graduation-cap rupee'],
  [go(1, -1, 'point'), 'arrow-up-right external-link send navigation phone-outgoing sword pencil'],
  [go(-1, 1, 'point'), 'arrow-down-left corner-down-left phone-incoming'],
  [go(1, 1, 'point'), 'arrow-down-right corner-down-right'],
  [go(-1, -1, 'point'), 'arrow-up-left'],
  [go(1, -0.6, 'point'), 'trending-up corner-up-right'],
  [go(1, 0.6, 'point'), 'trending-down'],
  [go(1, 0, 'point', 2), 'chevrons-right fast-forward'],
  [go(-1, 0, 'point', 2), 'chevrons-left rewind'],
  [go(0, -1, 'point', 2), 'chevrons-up'],
  [go(0, 1, 'point', 2), 'chevrons-down'],

  // round: what swells, piles up or is pushed along
  [go(1, 0, 'bulge'), 'unlock arrow-right-circle toggle-on sidebar volume megaphone bold sailboat bed battery-low user-plus'],
  [go(-1, 0, 'bulge'), 'user-minus arrow-left-circle toggle-off panel-right wallet moon banana'],
  [go(0, -1, 'bulge'), 'lightbulb arrow-up-circle trash folder user thumbs-up cart bag basket hourglass sprout hand hot-air-balloon backpack sofa rice-bowl pawn bug cat flashlight sneaker chair popcorn rabbit'],
  [go(0, 1, 'bulge'), 'eye-off arrow-down-circle thumbs-down inbox frown dog cloud-snow stamp strawberry skull'],
  [go(1, -1, 'bulge'), 'planet sparkles check-circle folder-check leaf phone-call satellite-dish message-check user-check potted-plant'],
  [go(-1, 1, 'bulge'), 'eraser'],
  [go(1, 1, 'bulge'), 'sticky-note'],

  // straight: what is ruled, slides or is scanned
  [go(1, 0), 'align-left check sliders barcode heading credit-card chart-line chart-area captions video cassette euro truck car id-card address-book door-open notebook mailbox cheese broom microwave indent'],
  [go(-1, 0), 'align-right outdent scooter bus train ambulance door'],
  [go(0, -1), 'smartphone laptop split chart-bar git-branch git-pull-request underline thermometer panel-bottom road hard-drive plug usb golf tooth pound cactus'],
  [go(0, 1), 'lamp panel-top parking save face-scan clipboard type presentation magnet mouse shirt yen utensils pilcrow dress stethoscope'],
  [go(1, -1), 'check-square edit key paperclip link file-check percent clipboard-check calendar-check bookmark-check tablet folder-open hammer axe wrench bird bone microscope shield-check'],
  [go(-1, 1), 'pin screwdriver carrot gavel'],
  [go(1, 1), 'search layout ban crop bell-off shield-off mic-off video-off phone-off cloud-off git-merge'],
  [go(1, -0.3), 'italic'],

  // a part at a time
  [go(1, 0, 'flat', 2), 'check-check quote users pause coins bike chart-candles cherry'],
  [go(1, 0, 'flat', 3), 'battery more-horizontal grip-horizontal kanban columns password message-circle shapes library map file-chart'],
  [go(1, 0, 'flat', 4), 'signal battery-full bank piano'],
  [go(0, 1, 'flat', 2), 'server message-text fridge'],
  [go(0, 1, 'flat', 3), 'menu list more-vertical grip-vertical table rows list-checks list-ordered file-text wrap-text clipboard-list newspaper playlist film network traffic-light chart-gantt'],
  [go(0, 1, 'flat', 4), 'align-justify printer remote-control'],
  [go(0, -1, 'flat', 2), 'archive candle'],
  [go(0, -1, 'flat', 3), 'layers database luggage traffic-cone piggy-bank grape'],
  [go(0, -1, 'flat', 4), 'dollar mic burger'],
  [go(0, -1, 'flat', 5), 'ladder paw-print'],
  [go(1, 1, 'flat', 2), 'copy files images languages'],
  [go(1, 1, 'flat', 3), 'workflow'],
  [go(1, -1, 'flat', 2), 'pill'],
  [go(1, -1, 'flat', 3), 'syringe'],
  [go(1, -1, 'flat', 4), 'ruler'],

  // blocks: what is made of pixels, bricks or keys
  [go(1, 0, 'pixel'), 'keyboard terminal puzzle bitcoin'],
  [go(0, -1, 'pixel'), 'building castle sim-card cash-register'],
  [go(0, 1, 'pixel'), 'calendar sd-card calculator'],
  [go(1, 1, 'pixel'), 'qr-code dashboard grid hash dice'],
  [go(1, -1, 'pixel', 4), 'stairs'],
  [go(1, -1, 'pixel'), 'chart-scatter'],

  // jagged: electric, torn, peaked
  [go(0, 1, 'zig'), 'zap cloud-lightning receipt mountain'],
  [go(0, -1, 'zig'), 'crown bluetooth'],
  [go(1, 0, 'zig'), 'activity heart-pulse battery-charging ticket factory audio-lines'],
  [go(1, -1, 'zig'), 'party'],

  // water: what holds it, floats on it or flows
  [go(0, -1, 'water'), 'droplet coffee beer wine flask soup milk soda cocktail bucket bathtub test-tube fuel toilet anchor ship trophy dna'],
  [go(1, 0, 'water'), 'waves wind flag signature infinity shuffle bridge music cloud-fog'],
  [go(-1, 0, 'water'), 'fish'],
  [go(1, -1, 'water'), 'eyedropper paintbrush'],

  // it runs down
  [go(0, 1, 'drip'), 'filter cake ice-cream pizza paint-roller cloud-rain umbrella store shower pen-tool ghost'],
  // fire
  [go(0, -1, 'flame'), 'flame campfire volcano rocket angry'],

  // ── From a spot, as a shape ──
  [bloom(), 'circle plus plus-circle info circle-dot watch atom'],
  [bloom('circle', [10.5, 10.5]), 'zoom-in'],
  [bloom('circle', [12, 13.5], 0), 'file-plus folder-plus calendar-plus message-plus lock'],
  [bloom('circle', [4, 4]), 'pointer'],
  [bloom('circle', [14, 14]), 'inspect'],
  [bloom('circle', [17, 6]), 'file'],
  [bloom('circle', [11, 14.5]), 'file-search'],
  [bloom('circle', [16, 8]), 'tag cloud-sun'],
  [bloom('circle', [5.5, 12]), 'share'],
  [bloom('circle', [5, 19]), 'route'],
  [bloom('circle', [6, 20]), 'message'],
  [bloom('circle', [12, 9.5]), 'map-pin user-circle passport'],
  [bloom('circle', [12, 15]), 'smile laugh speaker'],
  [bloom('circle', [8, 15]), 'radio'],
  [bloom('circle', [16, 12.5]), 'projector'],
  [bloom('circle', [17, 15]), 'picture-in-picture'],
  [bloom('circle', [12, 4]), 'joystick bell-ring lighthouse'],
  [bloom('circle', [12, 8]), 'drum gift hospital'],
  [bloom('circle', [12, 19]), 'home'],
  [bloom('circle', [12, 20]), 'balloon'],
  [bloom('circle', [12, 16.5]), 'sunrise'],
  [bloom('circle', [12, 14.5]), 'avocado'],
  [bloom('circle', [6, 6]), 'phone'],
  [bloom('circle', [8, 9]), 'image'],
  // rings that spread
  [bloom('circle', [12, 18], 0, 3), 'wifi'],
  [bloom('circle', [5, 19], 0, 3), 'rss'],
  [bloom('circle', [3, 20], 0, 3), 'cast'],
  [bloom('circle', [12, 13], 0, 3), 'fingerprint'],
  [bloom('circle', [12, 10.5], 0, 3), 'podcast'],
  [bloom('circle', [12, 12], 0, 3), 'target'],
  [bloom('circle', [17, 10], 0, 2), 'router'],

  [bloom('star'), 'star'],
  [bloom('star', [12, 15.5]), 'medal'],
  [bloom('star', [12, 9]), 'palm-tree'],
  [bloom('spark'), 'sparkle gem compass alert-circle shield-alert'],
  [bloom('spark', [16, 8], 90), 'wand'],
  [bloom('spark', [19, 5]), 'moon-star'],
  [bloom('spark', [19, 6], 90), 'bomb'],
  [bloom('spark', [12, 5]), 'ring'],
  [bloom('spark', undefined, 90), 'crosshair move'],
  [bloom('rays', undefined, 45), 'sun'],
  [bloom('heart'), 'heart'],
  [bloom('heart', [12, 15]), 'calendar-heart'],
  [bloom('petals', undefined, 72), 'flower badge-check badge-percent command cloud'],
  [bloom('petals', [12, 8.5]), 'tree chef-hat award'],
  [bloom('petals', [12, 20]), 'lotus'],
  [bloom('petals'), 'fried-egg palette'],
  [bloom('petals', [17, 6], 72), 'cookie'],
  [bloom('petals', [17, 8]), 'cloud-moon'],

  [bloom(3), 'triangle alert-triangle'],
  [bloom(4), 'diamond maximize kite close'],
  [bloom(4, [12, 14]), 'file-x folder-x calendar-x'],
  [bloom(4, undefined, 90), 'x-circle shield-x'],
  [bloom(4, [18, 12]), 'volume-off user-x'],
  [bloom(4, undefined, 45), 'square stop cpu'],
  [bloom(5, undefined, 36), 'soccer-ball'],
  [bloom(6), 'hexagon package'],
  [bloom(6, undefined, 60), 'citrus snowflake'],
  [bloom(6, [12, 13], 60), 'camera'],
  [bloom(6, [10, 12]), 'turtle'],
  [bloom(8), 'alert-octagon'],

  // turning
  [bloom('swirl', undefined, 180), 'settings refresh loader aperture steering-wheel chart-donut basketball'],
  [bloom('swirl', undefined, -180), 'rotate-ccw life-buoy vault tennis-ball'],
  [bloom('swirl', undefined, 360), 'disc tornado donut'],
  [bloom('swirl', undefined, 120), 'repeat at-sign help-circle'],
  [bloom('swirl', [14, 14], 180), 'redo'],
  [bloom('swirl', [10, 14], -180), 'undo'],
  [bloom('swirl', [12, 12], 180), 'rotate-device'],
  [bloom('swirl', [12, 14], 360), 'washing-machine'],
  [bloom('swirl', [12, 9], 360), 'lollipop'],
  [bloom('sweep'), 'clock spinner'],
  [bloom('sweep', [12, 14]), 'timer alarm-clock'],
  [bloom('sweep-back'), 'history'],
  [bloom('sweep', [11, 13]), 'chart-pie'],

  // from the edges in
  [closeIn(), 'braces webcam focus bread minus-circle'],
  [closeIn(4), 'minimize'],
  [closeIn('circle', [10.5, 10.5]), 'zoom-out'],
  [closeIn('circle', [12, 18]), 'wifi-off'],

  // ── Round a side ──
  [fan('bottom'), 'gauge rainbow siren headphones mushroom hard-hat accessibility watermelon'],
  [fan('bottom', true), 'headset cap power'],
  [fan('top'), 'bell scale'],
  [fan('left'), 'clapperboard'],
  [fan('left', true), 'scissors'],

  // ── A slit that opens ──
  [open(0), 'book butterfly globe shield code dumbbell brain glasses tent banknote git-commit arrow-left-right align-center minus vr-headset gamepad hanger heart-crack file-code frame'],
  [open(0, [12, 8]), 'helicopter'],
  [open(90), 'eye tv monitor scan text-cursor arrow-up-down chevrons-up-down strikethrough meh minus-square file-minus folder-minus calendar-minus bot'],
  [open(90, [12, 8]), 'bookmark school'],
  [open(45), 'bandage american-football'],
  [open(-45), 'candy'],
  [open(0, [12, 14]), 'briefcase toolbox'],
  [open(90, [12, 13]), 'first-aid'],
  [open(0, [14, 9]), 'apple'],
];

const WHAT_IF_NEW = go(0, -1, 'bulge');

/** Each icon's fill, by name. */
export const ICON_FILLS = Object.fromEntries(
  ROWS.flatMap(([fill, names]) => names.split(' ').map((name) => [name, fill])),
) as Record<IconName, Fill>;

const fronts = new Map<string, Front>();

/** An icon's front, worked out once. */
export function fillFront(name: string): Front {
  let front = fronts.get(name);
  if (!front) fronts.set(name, (front = frontOf(name as IconName, ICON_FILLS[name as IconName] ?? WHAT_IF_NEW)));
  return front;
}
