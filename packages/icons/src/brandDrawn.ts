import { CAMBODIA } from './brandCambodia.ts';

/**
 * Full-color logos drawn here, for brands the gilbarbara/logos set has no color one for (see
 * BRAND_ART in brandList.ts): SVG markup on the 24 × 24 box, built on Simple Icons' path for the
 * brand (`$path`), in the colors the brand gives. Ids are `kb-<name>-<n>`. `badge` is what the
 * badge look puts under the logo, where that's more than a square of one color.
 * `npm run brands` copies them into brands.generated.ts; nothing that ships imports this file.
 */
export const BRAND_DRAWN: Record<string, { art?: string; badge?: string }> = {
  ...Object.fromEntries(Object.entries(CAMBODIA).filter(([, { art, badge }]) => art || badge).map(([name, { art, badge }]) => [name, { art, badge }])),
  // the ornament in its gold, light at the flame's tip
  kbach: {
    art:
      '<defs><linearGradient id="kb-kbach-0" x1="8" y1="1" x2="17" y2="23" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#e3b566"/><stop offset=".5" stop-color="#c08a3c"/><stop offset="1" stop-color="#a06a26"/>' +
      '</linearGradient></defs><path fill="url(#kb-kbach-0)" d="$path"/>',
  },
  // the glyph in Instagram's gradient: warm from the bottom left, a purple wash from the top left
  instagram: {
    art:
      '<defs>' +
      '<radialGradient id="kb-instagram-0" cx="6.4" cy="25.85" r="25.7" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#fd5"/><stop offset=".1" stop-color="#fd5"/><stop offset=".5" stop-color="#ff543e"/><stop offset="1" stop-color="#c837ab"/>' +
      '</radialGradient>' +
      '<radialGradient id="kb-instagram-1" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="matrix(2.06 10.3 -42.42 8.49 -4.06 1.72)">' +
      '<stop offset="0" stop-color="#3771c8"/><stop offset=".13" stop-color="#3771c8"/><stop offset="1" stop-color="#60f" stop-opacity="0"/>' +
      '</radialGradient>' +
      '</defs>' +
      '<path fill="url(#kb-instagram-0)" d="$path"/><path fill="url(#kb-instagram-1)" d="$path"/>',
    badge:
      '<defs>' +
      '<radialGradient id="kb-instagram-2" cx="6.4" cy="25.85" r="25.7" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#fd5"/><stop offset=".1" stop-color="#fd5"/><stop offset=".5" stop-color="#ff543e"/><stop offset="1" stop-color="#c837ab"/>' +
      '</radialGradient>' +
      '<radialGradient id="kb-instagram-3" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="matrix(2.06 10.3 -42.42 8.49 -4.06 1.72)">' +
      '<stop offset="0" stop-color="#3771c8"/><stop offset=".13" stop-color="#3771c8"/><stop offset="1" stop-color="#60f" stop-opacity="0"/>' +
      '</radialGradient>' +
      '</defs>' +
      '<rect width="24" height="24" rx="5.5" fill="url(#kb-instagram-2)"/><rect width="24" height="24" rx="5.5" fill="url(#kb-instagram-3)"/>',
  },
  // the white ghost, outlined in black, on Snapchat's yellow
  snapchat: {
    art:
      '<rect width="24" height="24" rx="5.5" fill="#fffc00"/>' +
      '<path fill="#fff" stroke="#000" stroke-width="1.1" stroke-linejoin="round" transform="translate(3.6 3.6) scale(.7)" d="$path"/>',
  },
  // its eyes and mouth are holes in Simple Icons' path: dark under it fills them, on any page
  'hugging-face': {
    art: '<ellipse cx="12" cy="10.3" rx="6.9" ry="4.2" fill="#3a3b45"/><path fill="#ffd21e" d="$path"/>',
  },
  // the ring and the play mark are holes in Simple Icons' path: white under it fills them
  'youtube-music': {
    art: '<circle cx="12" cy="12" r="11" fill="#fff"/><path fill="#f00" d="$path"/>',
  },
  // the red tile in Apple Music's gradient, the note white
  'apple-music': {
    art:
      '<defs><linearGradient id="kb-apple-music-0" x1="12" y1="0" x2="12" y2="24" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0" stop-color="#fb5c74"/><stop offset="1" stop-color="#fa233b"/>' +
      '</linearGradient></defs>' +
      '<rect x="1" y="1" width="22" height="22" rx="5" fill="#fff"/><path fill="url(#kb-apple-music-0)" d="$path"/>',
  },
};
