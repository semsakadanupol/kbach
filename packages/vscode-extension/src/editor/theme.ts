// The theme a document uses, and what the providers read from it.
import * as vscode from 'vscode';
import * as path from 'node:path';
import type { ColorEntry } from '../defaultTheme';
import { DEFAULT_THEME_JSON, resolveHtmlThemeJson, resolveThemeJsonForDir, WEB_DEFAULT_THEME_JSON } from '../engine';
import { findProjectRoot } from '../projectRoot';
import { isHtml } from './documents';
import { logError, shortPath, showLog } from './log';

/**
 * Configs that failed to load, with the error: by project root, or `html:<page>` for a page's own.
 * The status bar shows them. The popup comes once, until the file changes.
 */
const configProblems = new Map<string, string>();
const configProblemsChanged = new vscode.EventEmitter<void>();
export const onConfigProblemsChanged = configProblemsChanged.event;

/** Parsed colors by theme JSON, so projects with the same theme share them. */
const colorsByTheme = new Map<string, Record<string, ColorEntry>>();

const htmlConfigKey = (fsPath: string) => `html:${fsPath}`;

/** What's wrong with the config this document uses, if anything. */
export function configProblemOf(document: vscode.TextDocument): string | undefined {
  if (document.uri.scheme !== 'file') return undefined;
  const { fsPath } = document.uri;
  const key = isHtml(document) ? htmlConfigKey(fsPath) : findProjectRoot(path.dirname(fsPath));
  return key ? configProblems.get(key) : undefined;
}

function reportConfigProblem(key: string, configName: string, error: unknown): void {
  if (configProblems.has(key)) return;

  const reason = error instanceof Error ? error.message : String(error);
  const problem = `${configName} didn't load, so the default theme is used`;
  configProblems.set(key, reason);
  logError(`${problem}: ${reason}`);
  configProblemsChanged.fire();
  void vscode.window.showWarningMessage(`Kbach: ${problem}. ${reason}`, 'Show Output').then((choice) => {
    if (choice) showLog();
  });
}

/** The document's theme: its project's (or its page's) config over the defaults. The defaults alone if that doesn't load. */
export async function themeOf(document: vscode.TextDocument): Promise<string> {
  return isHtml(document) ? themeOfPage(document) : themeOfProject(document);
}

async function themeOfPage(document: vscode.TextDocument): Promise<string> {
  if (document.uri.scheme !== 'file') return WEB_DEFAULT_THEME_JSON;

  const { fsPath } = document.uri;
  const key = htmlConfigKey(fsPath);
  try {
    const theme = await resolveHtmlThemeJson(document.getText(), fsPath);
    // It works again, so a later failure may warn again.
    if (configProblems.delete(key)) configProblemsChanged.fire();
    return theme;
  } catch (error) {
    reportConfigProblem(key, `${path.basename(fsPath)}'s window.kbachConfig`, error);
    return WEB_DEFAULT_THEME_JSON;
  }
}

async function themeOfProject(document: vscode.TextDocument): Promise<string> {
  if (document.uri.scheme !== 'file') return DEFAULT_THEME_JSON;

  const folder = path.dirname(document.uri.fsPath);
  try {
    return await resolveThemeJsonForDir(folder);
  } catch (error) {
    const root = findProjectRoot(folder);
    if (root) reportConfigProblem(root, shortPath(path.join(root, 'kbach.config.js')), error);
    return DEFAULT_THEME_JSON;
  }
}

export function colorsOf(themeJson: string): Record<string, ColorEntry> {
  let colors = colorsByTheme.get(themeJson);
  if (!colors) {
    colors = (JSON.parse(themeJson) as { colors: Record<string, ColorEntry> }).colors;
    colorsByTheme.set(themeJson, colors);
  }
  return colors;
}

/** The project's `compose` names and the classes each stands for. */
export function composeOf(themeJson: string): Record<string, string> {
  try {
    const { compose } = JSON.parse(themeJson) as { compose?: Record<string, string> };
    return compose && typeof compose === 'object' ? compose : {};
  } catch {
    return {};
  }
}

/** A color square for a hover or a completion, as Markdown. */
export function colorSwatch(color: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='14' height='14'><rect width='14' height='14' fill='${color}' stroke='#888' stroke-width='1'/></svg>`;
  return `![swatch](data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')})`;
}

export function forgetConfigProblem(root: string): void {
  configProblems.delete(root);
}

export function forgetAllConfigProblems(): void {
  configProblems.clear();
}

export function forgetThemeColors(): void {
  colorsByTheme.clear();
}
