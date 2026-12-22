export { setTheme, getTheme, defaultTheme } from './theme';
export type { ThemeConfig, ColorEntry, ContainerConfig } from './theme';
export { resolveStyle } from './nativeBridge';
export type { StyleObject } from './nativeBridge';

export { resolveKbachConfig, applyKbachConfig } from './config';
export type { KbachConfig } from './config';

// Dark mode: `useTheme()` works with or without `<ThemeProvider>`. The store functions are for code
// outside React components.
export { useTheme } from './useTheme';
// Expo Web's server rendering: the page's CSS and saved theme in the HTML. Nothing on a phone.
export { KbachStyles } from './KbachStyles';
export type { KbachStylesProps } from './KbachStyles';
export type { ThemeState } from './useTheme';
export { ThemeProvider } from './ThemeProvider';
export type { ThemeProviderProps, ThemeStorageAdapter } from './ThemeProvider';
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

// Dynamic tokens: `var(--name)` in a `className` that works on native too, set with
// `setDynamicToken` and read with `useDynamicToken`.
export { setDynamicToken, getDynamicToken, deleteDynamicToken, subscribeDynamicTokens } from './dynamicTokens';
export { useDynamicToken } from './useDynamicToken';

export { clsx } from './clsx';
export type { ClassValue, ClassDictionary, ClassArray } from './clsx';

// Optional components that render a real <button>, <h1>-<h6> or <p> on Expo Web. See
// semanticElements.tsx.
export { Button, Paragraph, H1, H2, H3, H4, H5, H6 } from './semanticElements';
export type { ButtonProps, ParagraphProps, HeadingProps } from './semanticElements';
