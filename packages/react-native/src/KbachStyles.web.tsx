import { serverCss } from './cssInjector.web';
import { themeScript } from './themeScript';
import type { KbachStylesProps } from './KbachStyles';

export type { KbachStylesProps } from './KbachStyles';

/**
 * Makes a server-rendered Expo Web page (the "server" and "static" output) arrive styled and in the
 * saved theme, before any JavaScript runs, so a reload doesn't flash. Wrap the app in it once, in
 * the root `_layout.tsx`:
 *
 *   <KbachStyles>
 *     <Slot />
 *   </KbachStyles>
 *
 * It renders, in this order:
 * 1. the theme script (themeScript.ts), before any content, so `<html>` has the saved light/dark
 *    choice before the browser paints anything;
 * 2. the app;
 * 3. a `<style>` with the CSS of every class the server rendered. It has to come after the app, as
 *    the classes are collected while the app renders; React moves it into `<head>` (`href` and
 *    `precedence`), where it blocks the first paint until it's read. It lands before
 *    react-native-web's own styles there, which is why css.rs gives Kbach's web selectors one more
 *    `[data-kb]`. In the browser React keeps the server's copy and doesn't render a new one; the
 *    browser's own stylesheet comes after it and holds every rule in order, so it wins any tie.
 */
export function KbachStyles({ children, defaultMode }: KbachStylesProps) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: themeScript(defaultMode) }} suppressHydrationWarning />
      {children}
      <ServerCss />
    </>
  );
}

// A component of its own, so `serverCss()` is read when React reaches it, after the app has
// rendered. Read inside KbachStyles itself, it would run before the app and find nothing.
function ServerCss() {
  return (
    <style href="kbach-ssr" precedence="kbach" data-kbach-ssr="">
      {serverCss()}
    </style>
  );
}
