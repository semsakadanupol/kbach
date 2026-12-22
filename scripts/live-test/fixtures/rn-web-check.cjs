// The published @kbach/react-native on the web, in jsdom: each web entry, through require() and
// through ESM import, loads its engine and writes a class's CSS into the page. The files are
// CommonJS only, so import() checks that ESM apps still get their named exports.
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
    ['jsx-runtime.web.js', 'require', 'jsx', 'p-[11px]', '11px'],
    ['jsx-dev-runtime.web.js', 'require', 'jsxDEV', 'p-[12px]', '12px'],
    ['jsx-runtime.web.js', 'import', 'jsx', 'p-[13px]', '13px'],
    ['jsx-dev-runtime.web.js', 'import', 'jsxDEV', 'p-[14px]', '14px'],
  ];
  for (const [file, how, fn, cls, value] of entries) {
    let why = '';
    try {
      const entry = how === 'import' ? await import(pathToFileURL(path.join(dist, file)).href) : require(path.join(dist, file));
      const el = entry[fn]('div', { className: cls });
      if (el.props.dataSet?.kb !== cls) why = `dataSet is ${JSON.stringify(el.props.dataSet)}`;
      else if (!css().includes(value)) why = 'no CSS for it in the page';
    } catch (e) {
      why = e.stack;
    }
    if (why) failed++;
    console.log(`${why ? 'FAIL' : 'ok  '} React Native web, ${file} by ${how}: ${cls}${why ? `: ${why}` : ''}`);
  }
  const index = require(path.join(dist, 'index.web.js'));
  const ok = typeof index.applyKbachConfig === 'function';
  console.log(`${ok ? 'ok  ' : 'FAIL'} React Native web, index.web.js loads`);
  process.exit(failed || !ok ? 1 : 0);
})();
