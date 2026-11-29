// The published @kbach/react-native (its dist/, with the react-native stub): variant groups and
// compose through its real JSX runtime, on Expo Go's JS engine (`js`) or the native path (`native`:
// the TurboModule backed by the engine's Node build, the same Rust the Android .so is built from).
//   node rn-check.cjs js|native
const path = require('node:path');
const { act } = require('react');
const TestRenderer = require('react-test-renderer');
const RN = require('react-native');

const mode = process.argv[2];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.__DEV__ = false;
if (mode === 'native') {
  const engine = require('@kbach/core-engine/node');
  globalThis.__kbachNative = { resolveStyle: (c, t, s, p, w) => engine.resolve_style_json(c, t, s, p, w) };
}
const dist = path.join(path.dirname(require.resolve('@kbach/react-native/package.json')), 'dist');
const { jsx } = require(path.join(dist, 'jsx-runtime.js'));
const { applyKbachConfig, toggleGlobalDarkMode, getGlobalDarkMode } = require(path.join(dist, 'index.js'));
// (console noise from React's test renderer isn't part of the result)
console.error = () => {};
applyKbachConfig({ compose: { btn: 'flex p-4 active:(bg-blue-6 opacity-50)', card: ['p-2', 'dark:rounded-xl'] } });

const hostOf = (r) => r.root.findAll((n) => typeof n.type === 'function' && n.type.displayName && n.props.style !== undefined)[0];
const mount = (type, props) => {
  let r;
  act(() => {
    r = TestRenderer.create(jsx(type, props));
  });
  return r;
};
const styleOf = (type, className, pressed = false, extra = {}) => {
  const r = mount(type, { className, ...extra });
  let s = hostOf(r).props.style;
  if (typeof s === 'function') s = s({ pressed });
  r.unmount();
  return JSON.stringify(s);
};
const light = () => getGlobalDarkMode() && act(() => toggleGlobalDarkMode());
const results = [];
const same = (name, a, b) => results.push([name, a === b && a !== '{}', `${a} vs ${b}`]);

// variant groups: a group styles exactly like its classes written out
for (const w of [400, 900]) {
  act(() => RN.__setWidth(w));
  for (const pressed of [false, true]) {
    same(`group = its classes (width ${w}, pressed ${pressed})`, styleOf(RN.Pressable, 'p-4 active:(bg-blue-6 opacity-50) md:(p-8)!', pressed), styleOf(RN.Pressable, 'p-4 active:bg-blue-6 active:opacity-50 md:p-8!', pressed));
  }
}
act(() => RN.__setWidth(400));
{
  // hover: groups apply once hovered
  const g = mount(RN.View, { className: 'p-4 hover:(bg-red-6 opacity-50)' });
  const f = mount(RN.View, { className: 'p-4 hover:bg-red-6 hover:opacity-50' });
  for (const r of [g, f]) act(() => hostOf(r).props.onHoverIn({}));
  same('hover: group, hovered', JSON.stringify(hostOf(g).props.style), JSON.stringify(hostOf(f).props.style));
}
{
  // a variant written first inside a group keeps its reactivity (fixed in 1.1.1-beta.1)
  light();
  const r = mount(RN.View, { className: 'p-4 disabled:(dark:rounded-xl)', disabled: true });
  const before = JSON.stringify(hostOf(r).props.style);
  act(() => toggleGlobalDarkMode());
  const after = JSON.stringify(hostOf(r).props.style);
  results.push(['dark: first inside a group follows a theme toggle', !before.includes('borderRadius') && after.includes('borderRadius'), `${before} -> ${after}`]);
}

// compose: a name styles like its classes, the element's own win, hidden variants stay reactive
light();
for (const pressed of [false, true]) {
  same(`compose name = its classes (pressed ${pressed})`, styleOf(RN.Pressable, 'btn', pressed), styleOf(RN.Pressable, 'flex p-4 active:bg-blue-6 active:opacity-50', pressed));
}
for (const written of ['btn p-2', 'p-2 btn']) {
  const s = styleOf(RN.View, written);
  results.push([`the element's own class wins: "${written}"`, JSON.parse(s).padding === 8, s]);
}
{
  const r = mount(RN.View, { className: 'card' });
  const before = JSON.stringify(hostOf(r).props.style);
  act(() => toggleGlobalDarkMode());
  const after = JSON.stringify(hostOf(r).props.style);
  results.push(['a dark: inside a compose name follows a theme toggle', !before.includes('borderRadius') && after.includes('borderRadius'), `${before} -> ${after}`]);
}

const failed = results.filter(([, ok]) => !ok);
console.log(
  failed.length
    ? `FAIL React Native, ${mode} engine (${results.length - failed.length}/${results.length})\n${failed.map(([n, , d]) => `  - ${n}: ${d}`).join('\n')}`
    : `ok   React Native, ${mode} engine (${results.length} checks)`,
);
process.exitCode = failed.length ? 1 : 0;
