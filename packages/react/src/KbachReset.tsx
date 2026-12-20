import { BASE_RESET, RESET_STYLE_ID } from './reset';
import { isRuntimeCSSDisabled } from './kb';

/**
 * Kbach's reset of the browser's default look, as a `<style>` in the page's HTML. For server
 * rendering without kbach.css: `kb()` injects the reset only once JS runs, so the first paint would
 * show the browser's look. Render it once, high in `<head>`.
 *
 * Renders nothing after `disableRuntimeCSS()`: kbach.css has the reset already.
 */
export function KbachReset() {
  if (isRuntimeCSSDisabled()) return null;
  return <style id={RESET_STYLE_ID}>{BASE_RESET}</style>;
}
