// Just enough of react-native for @kbach/react-native's dist to load and render in Node: host
// components, Appearance, Dimensions/useWindowDimensions (one cached snapshot, as React needs),
// and a TurboModuleRegistry that returns globalThis.__kbachNative (the "native" engine), or
// null (Expo Go's JS engine).
const React = require('react');

let width = 400;
let snapshot = { width, height: 800 };
const listeners = new Set();
const host = (name) => {
  const C = (props) => React.createElement(name, props, props.children);
  C.displayName = name;
  return C;
};

module.exports = {
  View: host('View'),
  Text: host('Text'),
  Pressable: host('Pressable'),
  Platform: { OS: 'android', select: (o) => o.android ?? o.default },
  Appearance: { getColorScheme: () => 'light', addChangeListener: () => ({ remove() {} }) },
  Dimensions: { get: () => ({ width, height: 800 }), addEventListener: () => ({ remove() {} }) },
  useWindowDimensions: () =>
    React.useSyncExternalStore(
      (cb) => (listeners.add(cb), () => listeners.delete(cb)),
      () => snapshot,
    ),
  TurboModuleRegistry: { get: () => globalThis.__kbachNative ?? null },
  NativeModules: {},
  __setWidth(w) {
    width = w;
    snapshot = { width, height: 800 };
    listeners.forEach((l) => l());
  },
};

// (never runs: the names, for Node to find them when an ES module imports this file)
0 && (module.exports = { View, Text, Pressable, Platform, Appearance, Dimensions, useWindowDimensions, TurboModuleRegistry, NativeModules });
