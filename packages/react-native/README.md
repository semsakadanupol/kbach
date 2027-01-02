# kbach-react-native

Utility classes for Expo. The same class names and config as
[`kbach-react`](https://www.npmjs.com/package/kbach-react). Plain JavaScript, no
native code: it runs in Expo Go, in Expo builds on Android and iOS, and on Expo Web.

## What's new in 0.0.1-beta.3

- **Fixed:** the order of classes never matters now: `pl-8` wins over `p-4`, and `w-8` over `size-4`, wherever you write them, on phones too.
- **Fixed:** `outline-none` on a box no longer hides the focus ring of the buttons inside it, on Expo Web.
- **Docs:** install commands say `@beta`. Without it, npm gives an empty package until the first stable release.
- **Docs:** `npx kbach-cli@beta init` sets a project up. It installed an empty package before.

**Documentation: [kbach.vercel.app](https://kbach.vercel.app)**

```tsx
<View className="flex-1 items-center justify-center bg-white dark:bg-black">
  <Text className="text-lg font-bold text-blue-6">Hello Kbach</Text>
</View>
```

## Install

```sh
npx kbach-cli@beta init
```

It finds Expo and sets everything up. You need Expo SDK 54 (React Native 0.81) or newer. To do it by hand:

1. `npm install kbach-react-native@beta`
2. Add the plugin to `babel.config.js`. **It's needed everywhere, Expo Go included;**
   without it `className` does nothing.

   ```js
   module.exports = function (api) {
     api.cache(true);
     return {
       presets: ['babel-preset-expo'],
       plugins: ['kbach-react-native/babel-plugin'],
     };
   };
   ```

3. Start again with a clean cache: `npx expo start --clear`. There's no native code,
   so a development build doesn't need rebuilding.

## Good to know

- **Colors go from 1 (lightest) to 12 (darkest):** `bg-blue-6`, not `bg-blue-500`.
- **A phone can't do everything CSS can.** Grid, gradients, filters, transitions,
  `group-*`, `peer-*`, `before:` and `after:` do nothing there. They work on Expo Web.
- **Sizes in brackets are px or rem:** `w-[240px]`, not `w-[10vw]`.
- **`disabled:` reads the element's own prop.** Give the `<Text>` inside a disabled
  button its own `disabled`.
- **Typos don't warn on a phone.** The VS Code extension (`kbach-vscode`) flags them
  as you type.

## Your own colors and sizes

```js
// kbach.config.js, at the project root
module.exports = {
  extend: {
    colors: {
      brand: '#ff6b35',
      surface: 'gray-1',
      dark: { surface: 'gray-11' }, // surface in dark mode
    },
    spacing: { gutter: 24 },
  },
  compose: { btn: 'px-4 py-2 rounded-lg bg-brand active:(opacity-80)' },
};
```

Now `bg-brand`, `p-gutter`, `bg-surface` and `btn` work. Quote names that have a
hyphen: `'surface-dim': '#121318'`.

## Dark mode

`dark:` follows the phone's setting. For a button:

```tsx
import { useTheme } from 'kbach-react-native';

const { isDark, toggle } = useTheme();
```

On a phone, to remember the choice, wrap the app once:
`<ThemeProvider persist={AsyncStorage}>`. On Expo Web the choice is remembered on its
own.

## Expo Web without a flash

Expo Web renders pages on the server first (the `server` and `static` outputs; Expo's
app template uses `server`). Wrap the app in `KbachStyles`, in the root `_layout.tsx`,
and the page arrives with its CSS and the saved light/dark choice, so a reload doesn't
flash:

```tsx
import { KbachStyles } from 'kbach-react-native';
import { Slot } from 'expo-router';

export default function RootLayout() {
  return (
    <KbachStyles>
      <Slot />
    </KbachStyles>
  );
}
```

On a phone it renders just the app. Text that depends on `useTheme()` shows the light
version until the JavaScript loads, since the server can't know the visitor's choice;
for words that must be right at once, write both and pick with `dark:hidden` and
`hidden dark:flex`.

## Colors and changing values

```tsx
import { setDynamicToken, useColors } from 'kbach-react-native';

const colors = useColors();
colors.blue[6];      // '#3b82f6'
colors.get('brand'); // your own color

setDynamicToken('accent', '#8b5cf6');
<View className="bg-[var(--accent)]" />; // changes wherever it's used
```

Set a token's first value inside your root component, not at the top of a file.

## Real HTML on Expo Web

`Button`, `Paragraph` and `H1` to `H6` become the matching HTML element:

```tsx
import { Button, H1 } from 'kbach-react-native';

<H1 className="text-2xl font-bold">Page title</H1>
```

## For AI assistants

AI models know Tailwind CSS, not Kbach. Run `npx kbach-cli@beta ai` to add Kbach's
rules to your project, or give your assistant the `llms.txt` in this package.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
See `dist/THIRD_PARTY_LICENSES.txt` for the Tailwind CSS
license notice.
