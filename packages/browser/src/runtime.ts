import { expandGroups, initKbachFrom } from '../../react/src/wasmLoader';
import { kb } from '../../react/src/kb';
import { setTheme } from '../../react/src/theme';
import { resolveKbachConfig, type KbachConfig } from '../../react/src/config';
import { ensureColorVariablesInjected } from '../../react/src/colorVariables';
import {
  resyncDomWithActiveTheme,
  setGlobalThemeMode,
  toggleGlobalDarkMode,
  type ThemeMode,
} from '../../react/src/darkModeStore';
import { toCdnTheme } from './cdnTheme';

/** What kbach-browser exposes as `window.Kbach`. */
export interface KbachCdnApi {
  /** Resolves once the engine is loaded and the page's existing classes have been styled. */
  ready: Promise<void>;
  /** Replaces the active config (same shape as `kbach.config.js`) and re-styles the whole page. */
  config(config: KbachConfig): void;
  /** Scans the whole page again. Rarely needed: added elements and `class` changes are noticed. */
  refresh(): void;
  /**
   * Light, dark, or as the system. Saved. Needs `darkMode: 'class'` or `'attribute'`: under the
   * default, `'media'`, the system's setting decides.
   */
  setMode(mode: ThemeMode): void;
  /** Switches between light and dark. Needs the same `darkMode` as `setMode`. */
  toggle(): void;
}

export interface StartKbachCdnOptions {
  document: Document;
  /** Where to fetch `kbach_core_engine_bg.wasm` from. */
  wasmUrl: string | URL;
  config?: KbachConfig;
}

/** An element's classes. Variant groups on it are written out as plain classes first. */
function classTokens(el: Element): string[] {
  // (not el.className, which isn't a string on SVG elements)
  let value = el.getAttribute('class');
  // A variant group can't match a selector as written, so the attribute becomes its flat classes.
  // Rewriting it fires the observer again, which then finds nothing to do.
  if (value && value.includes(':(')) {
    const flat = expandGroups(value);
    if (flat !== value) {
      el.setAttribute('class', flat);
      value = flat;
    }
  }
  return value ? value.split(/\s+/).filter(Boolean) : [];
}

/** The rule that keeps transitions off while the first styles go in. */
export const HOLD_TRANSITIONS_CSS = '*,*::before,*::after{transition:none!important}';

/**
 * Turns every transition off, and returns the function that turns them back on. That function first
 * applies the CSS written so far, then lifts the hold two frames later, so nothing animates from
 * the unstyled look.
 */
export function holdTransitions(document: Document): () => void {
  const hold = document.createElement('style');
  hold.setAttribute('data-kbach-hold', '');
  hold.textContent = HOLD_TRANSITIONS_CSS;
  (document.head ?? document.documentElement).appendChild(hold);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    void document.documentElement.offsetHeight;
    const win = document.defaultView;
    const nextFrame = (fn: () => void) => {
      if (win?.requestAnimationFrame) win.requestAnimationFrame(fn);
      else setTimeout(fn, 16);
    };
    nextFrame(() => nextFrame(() => hold.remove()));
  };
}

/**
 * The whole CDN script, run against one document (index.ts passes the real page; tests pass jsdom).
 * Each class goes to `kb()` once per config, in one batch per scan.
 */
export function startKbachCdn({ document, wasmUrl, config }: StartKbachCdnOptions): KbachCdnApi {
  const seen = new Set<string>();
  let engineReady = false;

  const styleTokens = (elements: Iterable<Element>): void => {
    if (!engineReady) return; // the post-init full scan covers everything before this
    const fresh: string[] = [];
    for (const el of elements) {
      for (const token of classTokens(el)) {
        if (seen.has(token)) continue;
        seen.add(token);
        fresh.push(token);
      }
    }
    if (fresh.length > 0) kb(fresh.join(' '));
  };

  const subtree = (root: Element): Element[] => [root, ...Array.from(root.querySelectorAll('[class]'))];
  const scanAll = () => styleTokens(subtree(document.documentElement));

  const applyConfig = (next: KbachConfig | undefined): void => {
    const resolved = resolveKbachConfig(next ?? {});
    setTheme(toCdnTheme(resolved));
    ensureColorVariablesInjected(resolved);
    resyncDomWithActiveTheme();
  };

  // Before the engine loads, so the dark-mode attribute/class and the color
  // variables are on <html> from the start.
  applyConfig(config);

  // Transitions stay off until the first styles are in, or every `transition-*` element would
  // animate from the browser's default look on each load.
  const releaseTransitions = holdTransitions(document);

  /** The elements a change touched: the one whose class changed, or the ones added. */
  const touchedBy = (record: MutationRecord): Element[] => {
    if (record.type === 'attributes') return [record.target as Element];
    const added = Array.from(record.addedNodes).filter((node) => node.nodeType === 1) as Element[];
    return added.flatMap(subtree);
  };
  const observer = new document.defaultView!.MutationObserver((records) => styleTokens(records.flatMap(touchedBy)));

  const ready = initKbachFrom(wasmUrl).then(
    () => {
      engineReady = true;
      scanAll();
      releaseTransitions();
      // Started only after the full scan, and on <html> so a script placed in
      // <head> still sees every element the parser adds to <body> afterwards.
      observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['class'],
      });
    },
    (error: unknown) => {
      releaseTransitions(); // the page's own transitions must still work
      throw error;
    },
  );

  return {
    ready,
    config(next) {
      applyConfig(next);
      // A new theme means every token has to be resolved again. kb()'s own
      // cache already invalidates on a theme change; `seen` is ours.
      seen.clear();
      scanAll();
    },
    refresh: scanAll,
    setMode: setGlobalThemeMode,
    toggle: toggleGlobalDarkMode,
  };
}
