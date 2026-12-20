/**
 * The utilities whose value is a color, for completion and the color picker. `divide-color`, not
 * `divide`: `divide-x` and the rest aren't colors, and `divide-[#hex]` gives no CSS.
 */
export const COLOR_PREFIXES = [
  'bg', 'text', 'border', 'ring', 'from', 'via', 'to', 'decoration', 'caret', 'accent', 'divide-color', 'outline', 'fill', 'stroke',
];
