// @kbach/react/tools: the pieces of Kbach that tools built on it need, the
// same code the build plugins and the VS Code extension run, so a tool
// never keeps its own copy (the docs' playground, kbach-vscode).
//
// - formatKbachCSS: a page's rules as the build plugin writes kbach.css
//   (reset, color variables, rules in cascade order), between KBACH_START
//   and KBACH_END in a stylesheet.
// - withColorVariables: a theme whose colors are CSS variables, as the
//   build gives the engine, so light/dark colors switch with the mode.
// - MODIFIERS, BASE_UTILITIES: class names for completion, generated from
//   the engine's own tests (npm run generate:vocabulary).
// - COLOR_PREFIXES: the utilities whose value is a color.
export { formatKbachCSS, KBACH_START, KBACH_END } from '../vite-plugin/format';
export type { RuleEntry } from '../vite-plugin/wasmNode';
export { withColorVariables } from '../colorVariables';
export { MODIFIERS, BASE_UTILITIES } from './generatedVocabulary';
export { COLOR_PREFIXES } from './colorPrefixes';

// Variant groups for editors: every class in a class string with its group's variants applied,
// and where its own text is (kbach-vscode, the docs playground).
export { classesWithOffsets, type ClassAt } from './groups';
