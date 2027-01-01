# kbach-react

Utility classes for React. Tailwind CSS-compatible names, Kbach's own colors, and
plain CSS made when you build: nothing runs in the browser.

## What's new in 0.0.1-beta.2

- **New:** `prose` makes an article with no classes look good: headings, lists, links, tables. `not-prose` keeps a part out.
- **Changed:** the third-party licenses are in `dist/THIRD_PARTY_LICENSES.txt`.
- **Docs:** ready-made parts, with scripts to copy, and a page about `prose`.

**Documentation: [kbach.vercel.app](https://kbach.vercel.app)**

```tsx
<button className="rounded-lg bg-blue-6 px-4 py-2 text-white hover:(bg-blue-7 shadow-lg)">
  Save
</button>
```

## Install

```sh
npx kbach-cli init
```

It finds Vite or Next.js and sets everything up. To do it by hand, run
`npm install kbach-react` and follow one of these:

### Vite

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { kbach } from 'kbach-react/vite';

export default defineConfig({ plugins: [kbach(), react()] });
```

```tsx
// main.tsx
import './kbach.css'; // the plugin creates this file
```

React Router's framework mode is the same: `plugins: [kbach(), reactRouter()]`, and
the import goes in `app/root.tsx`.

### Next.js

```js
// postcss.config.js
module.exports = { plugins: { 'kbach-react/postcss': {} } };
```

```css
/* app/globals.css: the plugin writes between these lines */
/* kbach:start */
/* kbach:end */
```

```js
// next.config.js: needed for variant groups, hover:(…)
const { withKbach } = require('kbach-react/next');
module.exports = withKbach({});
```

### Plain HTML

Use [`kbach-browser`](https://www.npmjs.com/package/kbach-browser): one script tag.

## Good to know

- **Colors go from 1 (lightest) to 12 (darkest):** `bg-blue-6`, not `bg-blue-500`.
- **Write every class in full.** The plugin reads your files as text, so it can't
  find `'bg-' + color`. Choose between whole classes instead:

  ```tsx
  <div className={danger ? 'bg-red-6' : 'bg-blue-6'} />
  ```

## Your own colors and sizes

```js
// kbach.config.js, at the project root
export default {
  extend: {
    colors: { brand: '#ff6b35', surface: { light: '#f9fafb', dark: '#111827' } },
    spacing: { gutter: 24 },
  },
};
```

Now `bg-brand`, `p-gutter` and `bg-surface` work, and `bg-surface` follows light and
dark by itself. Quote names that have a hyphen: `'surface-dim': '#121318'`.

## Name a set of classes

```js
export default {
  compose: { btn: 'px-4 py-2 rounded-lg bg-blue-6 text-white hover:(bg-blue-7)' },
};
```

```tsx
<button className="btn md:px-8">Save</button>
```

The element's own classes win over the ones in the name.

## Dark mode

`dark:` classes follow the system with no setup. For a button, choose how the mode is
stored:

```js
// kbach.config.js
export default { darkMode: 'class' };
```

```tsx
import { useTheme } from 'kbach-react';

const { isDark, toggle } = useTheme();
<button onClick={toggle}>{isDark ? 'Light' : 'Dark'}</button>;
```

In Next.js also add `suppressHydrationWarning` to `<html>` and `<KbachThemeScript />`
to `<head>`, so the right mode shows from the start. Vite does that for you.

## Classes and colors at run time

```ts
import { initKbach, kb } from 'kbach-react';

await initKbach(); // once, before the first kb()
const className = kb(`bg-${userColor}-6`);
```

```tsx
import { useColors } from 'kbach-react';

const colors = useColors();
<Chart color={colors.blue[6]} />;
```

If you know the possible classes, list them in the plugin instead:
`kbach({ safelist: ['bg-red-6', 'bg-blue-6'] })`.

## For AI assistants

AI models know Tailwind CSS, not Kbach. Run `npx kbach-cli ai` to add Kbach's
rules to your project, or give your assistant the `llms.txt` in this package.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
See `dist/THIRD_PARTY_LICENSES.txt` for the Tailwind CSS
license notice.
