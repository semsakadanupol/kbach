import * as vscode from 'vscode';
import { LANGUAGES } from '../detectFile';
import { isHtml } from './documents';
import { fileStatus, isInReactNativeProject } from './fileStatus';
import { shortPath } from './log';
import { configProblemOf } from './theme';

let item: vscode.StatusBarItem | undefined;

export function createStatusBar(): vscode.StatusBarItem {
  item = vscode.window.createStatusBarItem('kbach.status', vscode.StatusBarAlignment.Right, 100);
  item.name = 'Kbach';
  item.command = 'kbach.showOutput';
  return item;
}

/**
 * Says whether the extension works in the open file: ✓, ⊘ for off, or ⚠ when the config didn't
 * load. The tooltip says why, and a click opens the log. Hidden for other languages.
 */
export function updateStatusBar(): void {
  if (!item) return;
  const document = vscode.window.activeTextEditor?.document;
  if (!document || !LANGUAGES.includes(document.languageId)) {
    item.hide();
    return;
  }

  const status = fileStatus(document);
  const problem = status.active ? configProblemOf(document) : undefined;
  const tooltip = new vscode.MarkdownString();
  tooltip.supportThemeIcons = true;
  item.backgroundColor = undefined;

  if (!status.active) {
    item.text = '$(circle-slash) Kbach';
    tooltip.appendMarkdown(`**Kbach is off in this file.** ${status.reason}.`);
  } else if (problem) {
    item.text = '$(warning) Kbach';
    item.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    tooltip.appendMarkdown(`**The config didn't load,** so the default theme is used.\n\n`);
    tooltip.appendText(problem);
  } else {
    item.text = '$(check) Kbach';
    tooltip.appendMarkdown(`**Kbach is on** (${platformOf(document)}). ${status.reason}.`);
  }

  if (status.source) tooltip.appendMarkdown(`\n\n\`${shortPath(status.source)}\``);
  tooltip.appendMarkdown('\n\nClick for the log.');
  item.tooltip = tooltip;
  item.show();
}

function platformOf(document: vscode.TextDocument): string {
  if (isHtml(document)) return 'web page';
  return isInReactNativeProject(document) ? 'React Native' : 'web';
}
