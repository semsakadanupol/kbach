import { join } from 'node:path';
import { patchPostcssConfig } from '../codemods/postcssConfig';
import { ensureKbachCssMarkers } from '../codemods/globalsCssMarkers';
import { findFirstExisting } from '../fsFind';
import { findGlobalsCssFile } from '../findGlobalsCss';
import { installedVersion } from '../installed';
import { runScriptCommand } from '../pm';
import { rel } from '../ui';
import { aiRulesStep, createStep, darkModeStep, editStep, finish, installStep, type Answers, type Flow } from './steps';

const PACKAGE = '@kbach/react';
const POSTCSS_CONFIG_NAMES = ['postcss.config.js', 'postcss.config.mjs', 'postcss.config.cjs'];
const POSTCSS_SNIPPET = `module.exports = { plugins: { '@kbach/react/postcss': {} } };`;
const MARKERS_SNIPPET = `/* kbach:start */\n/* kbach:end */`;

export function nextPlan(root: string): string[] {
  const config = findFirstExisting(root, POSTCSS_CONFIG_NAMES);
  const css = findGlobalsCssFile(root);
  return [
    installedVersion(root, PACKAGE) ? `use the installed ${PACKAGE}` : `install ${PACKAGE}`,
    config ? `add the Kbach plugin to ${rel(root, config)}` : 'create postcss.config.js with the Kbach plugin',
    css ? `add the kbach markers to ${rel(root, css)}` : 'show the markers to add (no globals.css found)',
  ];
}

export async function runNextInit(opts: Flow, answers: Answers): Promise<void> {
  if (!(await installStep(opts, PACKAGE))) return;

  const config = findFirstExisting(opts.root, POSTCSS_CONFIG_NAMES);
  if (config) editStep(opts, config, patchPostcssConfig, "'@kbach/react/postcss'", POSTCSS_SNIPPET);
  else createStep(opts, join(opts.root, 'postcss.config.js'), `${POSTCSS_SNIPPET}\n`, "'@kbach/react/postcss'");

  const css = findGlobalsCssFile(opts.root);
  if (css) editStep(opts, css, ensureKbachCssMarkers, 'kbach:start / kbach:end', MARKERS_SNIPPET);
  else {
    opts.changes.manual(
      'No globals.css in app/, src/app/, styles/ or src/styles/. Add these markers to your global stylesheet, and import it once:',
      MARKERS_SNIPPET,
    );
  }

  darkModeStep(opts, answers.darkMode);
  aiRulesStep(opts, answers.aiRules);

  finish(opts, [
    `${runScriptCommand(opts.pm, 'dev')}     the CSS fills in between the markers`,
    '<div className="flex gap-4 bg-blue-6 text-white">',
  ]);
}
