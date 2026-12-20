import { readFileSync, statSync } from 'node:fs';
import { findKbachCssFile } from '../../findKbachCss';
import { findEntryFile, hasKbachCssImport } from '../../codemods/entryImport';
import { rel } from '../../ui';
import type { DoctorCheckResult } from '../types';

export function checkKbachCssGenerated(root: string): DoctorCheckResult {
  const cssPath = findKbachCssFile(root);
  if (!cssPath) {
    return {
      label: 'kbach.css exists',
      status: 'fail',
      fix: 'The dev server writes it on its first run: start it once. If you set the cssFile option, check that path.',
    };
  }
  if (statSync(cssPath).size === 0) {
    return {
      label: 'kbach.css exists',
      status: 'fail',
      fix: `${rel(root, cssPath)} is empty. Start the dev server once to fill it.`,
    };
  }

  const entryPath = findEntryFile(root);
  if (!entryPath) {
    return {
      label: 'kbach.css exists and is imported',
      status: 'fail',
      fix: `There's no src/main or app/root file to check. Import ${rel(root, cssPath)} once from your entry file.`,
    };
  }
  const imported = hasKbachCssImport(readFileSync(entryPath, 'utf-8'));
  return imported
    ? { label: 'kbach.css exists and is imported', status: 'pass' }
    : {
        label: 'kbach.css exists and is imported',
        status: 'fail',
        fix: `Add import './kbach.css'; to ${rel(root, entryPath)}.`,
      };
}
