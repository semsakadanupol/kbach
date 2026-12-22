/**
 * @kbach/react-native for Expo Web. Metro picks this file over index.ts when bundling for the web.
 * The theme and dark-mode exports are the same as index.ts. Instead of `resolveStyle`, it exports
 * `resolveClassName`, because the web uses real CSS and `dataSet` (see nativeBridge.web.ts).
 */
export { setTheme, getTheme, defaultTheme } from './theme';
export type { ThemeConfig, ColorEntry, ContainerConfig } from './theme';
export { resolveClassName } from './nativeBridge.web';

export { resolveKbachConfig, applyKbachConfig } from './config';
export type { KbachConfig } from './config';

// Dark mode: `useTheme()` works with or without `<ThemeProvider>`. The store functions are for code
// outside React components.
export { useTheme } from './useTheme';
// Expo Web's server rendering: the page's CSS and saved theme in the HTML. Nothing on a phone.
export { KbachStyles } from './KbachStyles.web';
export type { KbachStylesProps } from './KbachStyles.web';
export type { ThemeState } from './useTheme';
export { ThemeProvider } from './ThemeProvider';
export type { ThemeProviderProps } from './ThemeProvider';
export {
  getGlobalDarkMode,
  getGlobalThemeMode,
  setGlobalThemeMode,
  toggleGlobalDarkMode,
  subscribeGlobalDarkMode,
} from './darkModeStore';
export type { ThemeMode } from './darkModeStore';

export { useColors } from './useColors';
export type { ColorsAPI, ColorScale } from './useColors';

// Dynamic tokens: here `setDynamicToken` writes the real CSS property, so `var(--name)` just works.
// Exported so app code needs no platform check.
export { setDynamicToken, getDynamicToken, deleteDynamicToken, subscribeDynamicTokens } from './dynamicTokens';
export { useDynamicToken } from './useDynamicToken';

export { clsx } from './clsx';
export type { ClassValue, ClassDictionary, ClassArray } from './clsx';

// Optional components that render a real <button>, <h1>-<h6> or <p> on Expo Web. See
// semanticElements.tsx.
export { Button, Paragraph, H1, H2, H3, H4, H5, H6 } from './semanticElements';
export type { ButtonProps, ParagraphProps, HeadingProps } from './semanticElements';
