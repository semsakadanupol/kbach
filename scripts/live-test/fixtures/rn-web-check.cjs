// The published @kbach/react-native on the web (Expo Web), in jsdom with the react-native stub: each
// web entry, as CommonJS and as ESM, loads the engine embedded in the package and writes a class's
// CSS into the page. (The CommonJS ones share one file for it, dist/wasmBinary.generated.js.)
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');

const { window } = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://localhost/' });
Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, getComputedStyle: window.getComputedStyle, __DEV__: false });
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

const dist = path.join(path.dirname(require.resolve('@kbach/react-native/package.json')), 'dist');
const css = () =>
  [...document.querySelectorAll('style')].map((s) => s.textContent + [...(s.sheet?.cssRules ?? [])].map((r) => r.cssText).join('\n')).join('\n') +
  [...(document.adoptedStyleSheets ?? [])].flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join('\n');

(async () => {
  let failed = 0;
  // (a class of its own for each, so one entry's CSS can't pass for another's)
  const entries = [
    ['jsx-runtime.web.js', 'jsx', 'p-[11px]', '11px'],
    ['jsx-dev-runtime.web.js', 'jsxDEV', 'p-[12px]', '12px'],
    ['jsx-runtime.web.mjs', 'jsx', 'p-[13px]', '13px'],
    ['jsx-dev-runtime.web.mjs', 'jsxDEV', 'p-[14px]', '14px'],
  ];
  for (const [file, fn, cls, value] of entries) {
    let why = '';
    try {
      const entry = file.endsWith('.mjs') ? await import(pathToFileURL(path.join(dist, file)).href) : require(path.join(dist, file));
      const el = entry[fn]('div', { className: cls });
      if (el.props.dataSet?.kb !== cls) why = `dataSet is ${JSON.stringify(el.props.dataSet)}`;
      else if (!css().includes(value)) why = 'no CSS for it in the page';
    } catch (e) {
      why = e.stack;
    }
    if (why) failed++;
    console.log(`${why ? 'FAIL' : 'ok  '} React Native web, ${file}: ${cls}${why ? `: ${why}` : ''}`);
  }
  const index = require(path.join(dist, 'index.web.js'));
  const ok = typeof index.applyKbachConfig === 'function';
  console.log(`${ok ? 'ok  ' : 'FAIL'} React Native web, index.web.js loads`);
  process.exit(failed || !ok ? 1 : 0);
})();
