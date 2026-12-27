// The reset's `<style>` id, shared by `<KbachReset />` and kb(), so the reset is added once.
export const RESET_STYLE_ID = 'kbach-reset';

interface ResetRule {
  css: string;
  // The tags this rule is for. None means it always applies.
  tags?: string[];
}

// A list, so buildResetCSS() can keep only the rules a project's tags need. BASE_RESET is all of
// them, for when there's no scan (kb(), `<KbachReset/>`).
const RESET_RULES: ResetRule[] = [
  // border-style: solid means border-N utilities show a visible border without an extra border-solid class.
  // border-width: 0 keeps all elements borderless by default.
  { css: '*, *::before, *::after { box-sizing: border-box; border-width: 0; border-style: solid; border-color: currentColor; }' },
  { css: 'body { margin: 0; padding: 0; }' },
  { css: 'h1, h2, h3, h4, h5, h6 { margin: 0; font-size: inherit; font-weight: inherit; }', tags: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] },
  { css: 'p { margin: 0; }', tags: ['p'] },
  { css: 'a { color: inherit; text-decoration: none; }', tags: ['a'] },
  { css: 'ul, ol { margin: 0; padding: 0; list-style: none; }', tags: ['ul', 'ol'] },
  // Only a literal `<svg>` in source brings this in: an icon component never shows the text "svg".
  // The same goes for every tag here: tags are found by reading the source text.
  { css: 'img, video, svg { display: block; max-width: 100%; }', tags: ['img', 'video', 'svg'] },
  // `appearance: none` leaves checkbox, radio, range and select alone: it would hide their check mark, track and
  // arrow, with nothing in their place. :where() makes the :not() exclusions add no specificity.
  // Without it, the rule outweighs one class, and its `color: inherit` beat a `text-*` color on an
  // input.
  {
    css: "input:where(:not([type='checkbox']):not([type='radio']):not([type='range'])), textarea { appearance: none; -webkit-appearance: none; background: transparent; padding: 0; margin: 0; font: inherit; color: inherit; line-height: inherit; }",
    tags: ['input', 'textarea'],
  },
  // Checkbox, radio and range keep their native look; `accent-color` turns it to the text color.
  // Wrapped in :where(), since `input[type='range']` alone outweighs an `accent-*` class.
  {
    css: ":where(input[type='checkbox'], input[type='radio'], input[type='range']) { margin: 0; font: inherit; accent-color: currentColor; }",
    tags: ['input'],
  },
  // select keeps its native look; only its text and spacing are reset.
  { css: 'select { margin: 0; font: inherit; color: inherit; line-height: inherit; }', tags: ['select'] },
  { css: 'button { appearance: none; -webkit-appearance: none; background: transparent; padding: 0; margin: 0; font: inherit; color: inherit; cursor: pointer; line-height: inherit; text-align: inherit; }', tags: ['button'] },
  // Also `role="button"`, but only when a real `<button>` is somewhere in the source, since only
  // tags are scanned.
  { css: "button, [role='button'] { cursor: pointer; }", tags: ['button'] },
  { css: ':disabled { cursor: default; }', tags: ['button', 'input', 'select', 'textarea'] },
  { css: 'textarea { resize: vertical; }', tags: ['textarea'] },
  // Firefox renders placeholders at ~54% opacity by default; every other browser uses 1 —
  // normalize to 1 so placeholder color is consistent and fully controlled by the placeholder: modifier.
  { css: '::placeholder { opacity: 1; }', tags: ['input', 'textarea'] },
  { css: "input[type='number']::-webkit-inner-spin-button, input[type='number']::-webkit-outer-spin-button { margin: 0; }", tags: ['input'] },
  { css: "input[type='search']::-webkit-search-decoration, input[type='search']::-webkit-search-cancel-button { -webkit-appearance: none; }", tags: ['input'] },
  { css: 'fieldset { padding: 0; margin: 0; }', tags: ['fieldset'] },
  { css: 'table { border-collapse: collapse; border-spacing: 0; }', tags: ['table'] },
];

/** Every reset rule, unconditionally — the runtime injector (kb.ts) and <KbachReset/> use this as-is, since neither has source-scan information to prune against. */
export const BASE_RESET = RESET_RULES.map((r) => r.css).join('\n');

/**
 * The reset with only the rules for the tags in `usedTags`, plus those that always apply.
 * `undefined` gives the whole reset.
 */
export function buildResetCSS(usedTags: Set<string> | undefined): string {
  if (!usedTags) return BASE_RESET;
  return RESET_RULES.filter((r) => !r.tags || r.tags.some((t) => usedTags.has(t)))
    .map((r) => r.css)
    .join('\n');
}
