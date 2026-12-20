# @kbach/react-native

Utility classes for React Native and Expo. The same class names and config as
[`@kbach/react`](https://www.npmjs.com/package/@kbach/react).

**Documentation: [kbach.vercel.app](https://kbach.vercel.app)**

```tsx
<View className="flex-1 items-center justify-center bg-white dark:bg-black">
  <Text className="text-lg font-bold text-blue-6">Hello Kbach</Text>
</View>
```

## Install

```sh
npx @kbach/cli init
```

It finds Expo or the React Native CLI and sets everything up. To do it by hand:

1. `npm install @kbach/react-native`
2. Add the plugin to `babel.config.js`. **It's needed everywhere, Expo Go included;**
   without it `className` does nothing.

   ```js
   // Expo
   module.exports = function (api) {
     api.cache(true);
     return {
       presets: ['babel-preset-expo'],
       plugins: ['@kbach/react-native/babel-plugin'],
     };
   };
   ```

   ```js
   // React Native CLI
   module.exports = {
     presets: ['module:@react-native/babel-preset'],
     plugins: ['@kbach/react-native/babel-plugin'],
   };
   ```

3. Start again with a clean cache:

   | Project | Command |
   | :-- | :-- |
   | Expo Go, Expo Web | `npx expo start --clear` |
   | Expo dev client, EAS | `npx expo prebuild`, then `npx expo run:android` |
   | React Native CLI | `npx react-native start --reset-cache`, then rebuild the app |

## Good to know

- **Colors go from 1 (lightest) to 12 (darkest):** `bg-blue-6`, not `bg-blue-500`.
- **A phone can't do everything CSS can.** Grid, gradients, filters, transitions,
  `group-*`, `peer-*`, `before:` and `after:` do nothing there. They work on Expo Web.
- **Sizes in brackets are px or rem:** `w-[240px]`, not `w-[10vw]`.
- **`disabled:` reads the element's own prop.** Give the `<Text>` inside a disabled
  button its own `disabled`.
- **iOS and Expo Go** use a JavaScript engine that covers a little less than Android.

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
import { useTheme } from '@kbach/react-native';

const { isDark, toggle } = useTheme();
```

To remember the choice, wrap the app once:
`<ThemeProvider persist={AsyncStorage}>`.

## Colors and changing values

```tsx
import { setDynamicToken, useColors } from '@kbach/react-native';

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
import { Button, H1 } from '@kbach/react-native';

<H1 className="text-2xl font-bold">Page title</H1>
```

## For AI assistants

AI models know Tailwind CSS, not Kbach. Run `npx @kbach/cli ai` to add Kbach's
rules to your project, or give your assistant the `llms.txt` in this package.

## License

MIT

Tailwind CSS is a trademark of Tailwind Labs Inc. Kbach is an independent
project and is not affiliated with, sponsored by, or endorsed by Tailwind Labs.
See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for the Tailwind CSS
license notice.
