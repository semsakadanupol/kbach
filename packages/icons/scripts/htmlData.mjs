// What VS Code's HTML editor (and the docs' playground) suggests for <kb-icon> and <kb-brand>, in
// VS Code's custom data format: https://code.visualstudio.com/api/extension-guides/custom-data-extension
// Pure, so a test can run it on src/; html-data.mjs writes it to dist/ at the end of a build.

const plain = (names) => names.map((name) => ({ name }));

/** A picture of an icon for the suggestion's details. Mid gray: it has to show on light and dark. */
const picture = (name, svg) => ({ kind: 'markdown', value: `![${name}](data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')})` });

export function htmlData({ iconNames, iconSvg, ICON_VARIANTS, ICON_ANIMATIONS, ICON_TRIGGERS, brandNames, brandTitle, BRAND_VARIANTS }) {
  return {
    version: 1.1,
    tags: [
      {
        name: 'kb-icon',
        description: 'A Kbach icon, as big as the text around it and in its color. Size and color it with classes, any CSS, or `size` and `color`.',
        attributes: [
          { name: 'name', description: 'Which icon.', values: iconNames.map((name) => ({ name, description: picture(name, iconSvg(name, { size: 64, color: '#8b949e' })) })) },
          { name: 'size', description: 'A number is pixels, or any CSS length. As big as the text when left out. A class wins over it.' },
          { name: 'color', description: 'Any CSS color. The text’s when left out. A class wins over it.' },
          { name: 'variant', description: 'How it looks. `outline` when left out.', values: plain(ICON_VARIANTS) },
          { name: 'hover', description: 'Another look while the button, link or `group` around it is hovered, pressed or focused.', values: plain(ICON_VARIANTS) },
          { name: 'animate', description: 'How it moves. `auto` is the icon’s own motion, and what `animate` alone means.', values: plain(ICON_ANIMATIONS) },
          { name: 'trigger', description: 'When it moves. `always` when left out. `hover` follows the button or link around the icon.', values: plain(ICON_TRIGGERS) },
          { name: 'repeat', description: '`true` to loop, `false` for once, or a number of times.', values: plain(['true', 'false']) },
          { name: 'duration', description: 'One round of the animation, in milliseconds.' },
          { name: 'delay', description: 'The wait before the animation starts, in milliseconds.' },
          { name: 'morph', description: 'When `name` or `variant` changes, the new icon grows out of the old one.', valueSet: 'v' },
          { name: 'tone', description: 'A color for duotone’s tint and sparkle’s stars.' },
          { name: 'label', description: 'What the icon means, for screen readers. Leave it out when there’s text beside it.' },
        ],
      },
      {
        name: 'kb-brand',
        description: 'A brand’s logo, as big as the text around it. Each logo is its owner’s trademark.',
        attributes: [
          { name: 'name', description: 'Which brand.', values: brandNames.map((name) => ({ name, description: brandTitle(name) })) },
          { name: 'size', description: 'A number is pixels, or any CSS length. As big as the text when left out. A class wins over it.' },
          { name: 'color', description: 'The `mono` look’s color. The text’s when left out. A class wins over it.' },
          { name: 'variant', description: '`mono` (when left out) is the text’s color, `brand` the brand’s own, `badge` a rounded square of it.', values: plain(BRAND_VARIANTS) },
          { name: 'label', description: 'What the logo means, for screen readers.' },
        ],
      },
    ],
  };
}
