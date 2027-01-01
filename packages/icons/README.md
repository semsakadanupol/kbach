# kbach-icons

Kbach's icon set: more than 550 icons with one look, drawn for a 24 × 24 box with a round
1.5px stroke. Each comes in three looks (outline, solid, duotone) and can draw itself, pop,
sparkle, spin and more. The same names and props work in React, React Native (Expo) and
plain HTML, and you size and color them with classes, like text. Plus 383 brand logos
(social apps, messengers, big tech) in their real shapes and colors.

## What's new in 0.0.1-beta.2

- **New:** 33 logos of Cambodia's banks and payment services: ABA, ACLEDA, Wing, Bakong, KHQR and more.
- **New:** one script tag for plain HTML. It draws `<kb-icon>` and `<kb-brand>`, and loads the logos only if the page has one.
- **Changed:** `animate="fill"` follows each icon's own shape, and every icon's animation was looked at again.
- **Changed:** a fine cut gives 42 solid icons more depth, and parts that ran together some room: home, flag, phone, headphones, trophy and more.
- **Fixed:** solid icons that looked like something else when filled: ruler, drum, axe, library, soda, bucket, laptop, mailbox, piano, syringe and butterfly.
- **Fixed:** `draw`, `fill` and `auto` crashed on Android.
- **Fixed:** some logos had the wrong colors in their gradients on phones.

## React

```sh
npm install kbach-icons
```

```jsx
import { Icon } from 'kbach-icons/react';

<Icon name="home" className="size-5 text-ink" />
<Icon name="heart" variant="solid" animate="pop" />
<Icon name="check-circle" animate="draw" trigger="in-view" />
<Icon name="bell" animate="auto" />
<Icon name={dark ? 'moon' : 'sun'} morph />
```

## React Native (Expo)

```sh
npm install kbach-icons
npx expo install react-native-svg
```

```jsx
import { Icon } from 'kbach-icons/react-native';

<Icon name="home" className="size-6 text-ink dark:text-white" />
```

Expo Web draws a plain `<svg>` and doesn't need react-native-svg. You need Expo SDK 54
(React Native 0.81) or newer.

## HTML

```html
<script src="https://cdn.jsdelivr.net/npm/kbach-browser"></script>
<script src="https://cdn.jsdelivr.net/npm/kbach-icons"></script>

<kb-icon name="home" class="size-5 text-ink"></kb-icon>
<kb-icon name="bell" variant="duotone" animate="wiggle" trigger="hover"></kb-icon>
```

The **Kbach IntelliSense** extension for VS Code suggests the names, looks and animations
inside the quotes. Without it, if you installed the package, add this to
`.vscode/settings.json`:

```json
{ "html.customData": ["./node_modules/kbach-icons/dist/html-data.json"] }
```

## Looks and animations

| Prop | Values |
| :-- | :-- |
| `variant` | `outline` (the default), `solid`, `duotone` |
| `tone` | The color of duotone's tint and of sparkle's stars |
| `animate` | `auto` (each icon's own motion), `draw`, `fill`, `pop`, `sparkle`, `spin`, `pulse`, `beat`, `bounce`, `shake`, `wiggle`, `float`, `ping` |
| `trigger` | `always` (the default), `hover`, `group-hover` (an ancestor with the `group` class), `in-view` |
| `repeat`, `duration`, `delay` | `true`, `false` or a count, and milliseconds |
| `morph` | A new `name` or `variant` grows out of the old one |

`auto` moves every icon like the thing it is: a bell swings, a lid lifts, a clock's hands go
round. `draw` draws the lines, then fills a solid icon. `fill` also suits the icon: a
battery charges bar by bar, a star grows out as a star, a cup fills with a liquid. `draw`, `fill`
and `pop` play once; the rest loop. Nothing moves for readers who ask for less motion. On a phone `hover` and `group-hover` don't play.

## Meaning

Icons are hidden from screen readers unless you say what they mean: `title` on
`<Icon>`, `label` on `<kb-icon>`. A button with only an icon can carry the
`aria-label` itself.

## Brand logos

Facebook, Instagram, X, TikTok, YouTube, WhatsApp, Discord, GitHub, Google, Apple, Spotify
and more, and Cambodia's banks and payment services (ABA, ACLEDA, Wing, Bakong, KHQR), each in three looks: `mono` (the text's color, the default), `brand` (its own
colors: the full-color logo, gradients and all, for Google, Instagram, Chrome, Figma,
WhatsApp and 100 more) and `badge` (on a rounded square of its color).

```jsx
import { BrandIcon } from 'kbach-icons/brands/react'; // or '/brands/react-native'

<BrandIcon name="github" className="size-6" title="GitHub" />
<BrandIcon name="instagram" variant="brand" />
<BrandIcon name="whatsapp" variant="badge" className="size-10" />
```

```html
<!-- the same script as the icons -->
<script src="https://cdn.jsdelivr.net/npm/kbach-icons"></script>

<kb-brand name="youtube" variant="brand" label="YouTube"></kb-brand>
```

The logos live in their own files: an app that only uses `Icon` doesn't load them, and
neither does an HTML page without a `<kb-brand>`.
`brandNames` and `brandGroups` (from `kbach-icons/brands`) list them. They come from
[Simple Icons](https://simpleicons.org) and [gilbarbara/logos](https://github.com/gilbarbara/logos)
(both CC0), and the Cambodian ones are traced from the owners' own pictures. **Each logo is a trademark of its owner**: use it to point to that brand, as
its guidelines allow. `BRANDS.md` lists every logo with its guidelines.

A full-color logo's gradients have ids. When a page draws the same one twice and may hide
the first (a menu for phones, another for wide screens), give each its own `id`:
`<BrandIcon name="instagram" variant="brand" id="footer-ig" />`.

## Names

`import { iconNames, iconGroups } from 'kbach-icons'` lists them all, and every
icon is shown on the docs site. The paths themselves are `ICON_PATHS`, and
`iconPlan()` says what each look draws, if you'd like to draw them your own way.
`iconSvg('bell', { variant: 'solid', size: 48, color: '#e11d48' })` gives a whole `.svg`
file's text, and `brandSvg('github', 'brand')` (from `kbach-icons/brands`) a logo's. With `animate` (and `trigger`), an svg you paste into your own HTML moves,
where the page has `ICON_MOTION_CSS`, and `iconMotionCss('bell')` for `auto`.

MIT
