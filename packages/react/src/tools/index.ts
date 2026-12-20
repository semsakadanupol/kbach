// @kbach/react/tools: what tools built on Kbach need, the same code the plugins run (used by the
// docs playground and kbach-vscode).
//
// - formatKbachCSS: rules written as kbach.css has them, between KBACH_START and KBACH_END.
// - withColorVariables: a theme whose light/dark colors are CSS variables.
// - MODIFIERS, BASE_UTILITIES: class names for completion (npm run generate:vocabulary).
// - COLOR_PREFIXES: the utilities whose value is a color.
export { formatKbachCSS, KBACH_START, KBACH_END } from '../vite-plugin/format';
export type { RuleEntry } from '../vite-plugin/wasmNode';
export { withColorVariables } from '../colorVariables';
export { MODIFIERS, BASE_UTILITIES } from './generatedVocabulary';
export { COLOR_PREFIXES } from './colorPrefixes';

// Variant groups for editors: every class in a class string with its group's variants applied,
// and where its own text is (kbach-vscode, the docs playground).
export { classesWithOffsets, type ClassAt } from './groups';
