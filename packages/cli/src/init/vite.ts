import { patchViteConfig } from '../codemods/viteConfig';
import { findEntryFile, patchEntryFileImport } from '../codemods/entryImport';
import { findFirstExisting } from '../fsFind';
import { installedVersion } from '../installed';
import { runScriptCommand } from '../pm';
import { rel } from '../ui';
import { aiRulesStep, darkModeStep, editStep, finish, installStep, type Answers, type Flow } from './steps';

const PACKAGE = '@kbach/react';
const VITE_CONFIG_NAMES = ['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs'];

const VITE_SNIPPET = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { kbach } from '@kbach/react/vite';

export default defineConfig({ plugins: [kbach(), react()] });`;

const IMPORT_SNIPPET = `import './kbach.css';`;

/** What `init` is going to do here, shown before it asks anything. */
export function vitePlan(root: string): string[] {
  const config = findFirstExisting(root, VITE_CONFIG_NAMES);
  const entry = findEntryFile(root);
  return [
    installedVersion(root, PACKAGE) ? `use the installed ${PACKAGE}` : `install ${PACKAGE}`,
    config ? `add kbach() to ${rel(root, config)}` : 'show the vite.config code to paste (none found)',
    entry ? `import ./kbach.css in ${rel(root, entry)}` : 'show the kbach.css import to add (no entry file found)',
  ];
}

export async function runViteInit(opts: Flow, answers: Answers): Promise<void> {
  if (!(await installStep(opts, PACKAGE))) return;

  const config = findFirstExisting(opts.root, VITE_CONFIG_NAMES);
  if (config) editStep(opts, config, patchViteConfig, 'kbach() before react()', VITE_SNIPPET);
  else opts.changes.manual('No vite.config.{ts,js,mts,mjs} found. Add this yourself:', VITE_SNIPPET);

  const entry = findEntryFile(opts.root);
  if (entry) editStep(opts, entry, patchEntryFileImport, IMPORT_SNIPPET, IMPORT_SNIPPET);
  else opts.changes.manual('No src/main.* or app/root.* found. Import kbach.css once from your entry file:', IMPORT_SNIPPET);

  darkModeStep(opts, answers.darkMode);
  aiRulesStep(opts, answers.aiRules);

  finish(opts, [
    `${runScriptCommand(opts.pm, 'dev')}     kbach.css fills in on the first run`,
    '<div className="flex gap-4 bg-blue-6 text-white">',
  ]);
}
