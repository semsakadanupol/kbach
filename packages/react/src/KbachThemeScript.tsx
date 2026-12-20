import { themeScript, type ThemeScriptOptions } from './themeScript';

/**
 * The no-flash theme script for server-rendered apps (Next.js, React Router): render it in
 * `<head>`, and the saved light/dark choice is on `<html>` before the first paint.
 *
 *   <html lang="en" suppressHydrationWarning>
 *     <head><KbachThemeScript /></head>
 *
 * Give it the same `defaultMode` as your `<ThemeProvider>`. `<html>` still needs
 * `suppressHydrationWarning`: the script changes its class before React takes over. With Vite and
 * an index.html, the plugin adds the script itself.
 */
export function KbachThemeScript(props: ThemeScriptOptions) {
  return <script dangerouslySetInnerHTML={{ __html: themeScript(props) }} />;
}
