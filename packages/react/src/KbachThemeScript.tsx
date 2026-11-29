import { themeScript, type ThemeScriptOptions } from './themeScript';

/**
 * The no-flash theme script for server-rendered apps (Next.js, React Router, 2026-11-29): render it
 * in `<head>`, and the saved light/dark choice is on `<html>` before the first paint.
 *
 *   <html lang="en" suppressHydrationWarning>
 *     <head><KbachThemeScript /></head>
 *
 * Give it the same `defaultMode` as your `<ThemeProvider>`. `<html>` still needs
 * `suppressHydrationWarning`: the script changes its class before React takes over. With Vite and
 * an index.html, the plugin adds the script by itself and you don't need this.
 */
export function KbachThemeScript(props: ThemeScriptOptions) {
  return <script dangerouslySetInnerHTML={{ __html: themeScript(props) }} />;
}
