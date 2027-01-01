// The classes the project's own CSS defines (`.card` in styles.css), which aren't typos.
import * as vscode from 'vscode';
import * as path from 'node:path';
import { readFileSync } from 'node:fs';
import { isInSkippedDir, SKIPPED_DIRS } from '../detectFile';
import { findProjectRoot } from '../projectRoot';
import { classesInCss, isUserStylesheet, pageCssClasses } from '../userCss';
import { isHtml } from './documents';

export const STYLESHEETS = '**/*.{css,scss,less}';
const SKIPPED = `**/{${SKIPPED_DIRS.join(',')}}/**`;
const MOST_STYLESHEETS = 5000;

const classesByStylesheet = new Map<string, Set<string>>();

/** All the classes under each project root, put together when asked for. */
const classesByRoot = new Map<string, Set<string>>();

function isOwnStylesheet(uri: vscode.Uri): boolean {
  return uri.scheme === 'file' && isUserStylesheet(uri.fsPath) && !isInSkippedDir(uri.fsPath);
}

/** Reads a stylesheet that was added or edited. False if it isn't one of the project's own. */
export function readStylesheet(uri: vscode.Uri): boolean {
  if (!isOwnStylesheet(uri)) return false;
  classesByRoot.clear();
  try {
    classesByStylesheet.set(uri.fsPath, classesInCss(readFileSync(uri.fsPath, 'utf-8')));
  } catch {
    classesByStylesheet.delete(uri.fsPath);
  }
  return true;
}

export function forgetStylesheet(uri: vscode.Uri): boolean {
  if (!isOwnStylesheet(uri)) return false;
  classesByRoot.clear();
  classesByStylesheet.delete(uri.fsPath);
  return true;
}

export async function readAllStylesheets(): Promise<void> {
  const uris = await vscode.workspace.findFiles(STYLESHEETS, SKIPPED, MOST_STYLESHEETS);
  classesByStylesheet.clear();
  classesByRoot.clear();
  uris.forEach(readStylesheet);
}

function isInside(root: string, file: string): boolean {
  const relative = path.relative(root, file);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

function classesUnder(root: string): Set<string> {
  let classes = classesByRoot.get(root);
  if (!classes) {
    classes = new Set();
    for (const [file, fileClasses] of classesByStylesheet) {
      if (isInside(root, file)) fileClasses.forEach((name) => classes!.add(name));
    }
    classesByRoot.set(root, classes);
  }
  return classes;
}

/** From every stylesheet of the document's project. For a page, from its `<style>` blocks and the local stylesheets it links too. */
export function ownCssClasses(document: vscode.TextDocument): Set<string> {
  if (document.uri.scheme !== 'file') return new Set();

  const { fsPath } = document.uri;
  const folder = path.dirname(fsPath);
  const root = findProjectRoot(folder) ?? vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath ?? folder;
  const projectClasses = classesUnder(root);
  if (!isHtml(document)) return projectClasses;
  return new Set([...pageCssClasses(document.getText(), fsPath), ...projectClasses]);
}
