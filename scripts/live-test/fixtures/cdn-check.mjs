// The published @kbach/browser, loaded from jsDelivr into jsdom with the real network: a page
// with variant groups and compose names (window.kbachConfig).
//   node cdn-check.mjs <@kbach/browser version>
import { JSDOM } from 'jsdom';

const version = process.argv[2];
const src = `https://cdn.jsdelivr.net/npm/@kbach/browser@${version}`;
const html = `<!doctype html><html><head>
<script>
  window.kbachConfig = {
    darkMode: 'class',
    compose: { btn: 'px-4 py-2 rounded-lg', 'btn-primary': ['btn bg-blue-6 text-white', 'hover:(bg-blue-7 shadow-lg) dark:bg-blue-5'] },
  };
</script>
<script src="${src}"></script>
</head><body>
  <div id="g" class="p-4 hover:(bg-blue-7 shadow-lg) dark:(text-white hover:underline)">groups</div>
  <button id="c" class="btn-primary md:btn px-8">compose</button>
</body></html>`;

const fetched = [];
const dom = new JSDOM(html, {
  url: 'http://127.0.0.1:5500/index.html',
  runScripts: 'dangerously',
  resources: 'usable',
  beforeParse(window) {
    window.Response = Response;
    window.fetch = (url, init) => (fetched.push(String(url)), fetch(url, init));
  },
});
const { window } = dom;
const fail = [];
try {
  await new Promise((resolve, reject) => {
    window.addEventListener('load', resolve);
    setTimeout(() => reject(new Error(`the page didn't load (${src})`)), 30_000);
  });
  if (!window.Kbach) throw new Error(`window.Kbach is missing: ${src} didn't run (not on jsDelivr yet?)`);
  await window.Kbach.ready;
  await new Promise((r) => setTimeout(r, 50));
  const css = [...window.document.querySelectorAll('style')]
    .map((el) => [...(el.sheet?.cssRules ?? [])].map((r) => r.cssText).join('\n') || el.textContent)
    .join('\n');
  const check = (ok, msg) => ok || fail.push(msg);
  const cls = (id) => window.document.getElementById(id).getAttribute('class');
  check(fetched.some((u) => u.includes(`@kbach/browser@${version}/dist/kbach_core_engine_bg.wasm`)), `the wasm came from ${fetched.join(', ')}`);
  check(cls('g') === 'p-4 hover:bg-blue-7 hover:shadow-lg dark:text-white dark:hover:underline', `the group wasn't expanded on the page: ${cls('g')}`);
  check(css.includes('.hover\\:bg-blue-7:hover'), 'no rule for hover:bg-blue-7');
  check(css.includes('.dark\\:hover\\:underline'), 'no rule for dark:hover:underline');
  check(cls('c') === 'btn-primary md:btn px-8', `compose names were rewritten: ${cls('c')}`);
  check(/\.btn-primary\s*\{[^}]*padding-left:\s*16px/.test(css), 'no .btn-primary padding rule');
  check(css.includes('.btn-primary:hover'), 'no .btn-primary:hover rule');
  check(/\.dark \.btn-primary\s*\{/.test(css), 'no .dark .btn-primary rule');
  check(/\.md\\:btn\s*\{[^}]*padding/.test(css), 'no .md\\:btn rule');
} catch (err) {
  fail.push(err.message);
}
console.log(fail.length ? `FAIL CDN (${src})\n  - ${fail.join('\n  - ')}` : `ok   CDN (${src})`);
window.close();
process.exit(fail.length ? 1 : 0);
