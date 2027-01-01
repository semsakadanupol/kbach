import * as vscode from 'vscode';
import { BASE_UTILITIES, COLOR_PREFIXES, MODIFIERS } from 'kbach-react/tools';
import { isInsideClassNameContext, isInsideHtmlClassContext } from '../completionContext';
import { describeToken } from '../engine';
import { isHtml } from './documents';
import { isKbachDocument } from './fileStatus';
import { colorsOf, colorSwatch, composeOf, themeOf } from './theme';

/** The class list of each theme, built once: every one of its thousands of items asks the engine. */
const classItemsByTheme = new Map<string, vscode.CompletionItem[]>();

export function forgetCompletions(): void {
  classItemsByTheme.clear();
}

export class KbachCompletionProvider implements vscode.CompletionItemProvider {
  async provideCompletionItems(document: vscode.TextDocument, position: vscode.Position): Promise<vscode.CompletionItem[]> {
    if (!isKbachDocument(document) || !isInsideClass(document, position)) return [];

    const themeJson = await themeOf(document);
    const line = document.lineAt(position.line).text.slice(0, position.character);
    return endsWithColorPrefix(line) ? colorItems(themeJson) : classItems(themeJson);
  }
}

function isInsideClass(document: vscode.TextDocument, position: vscode.Position): boolean {
  const textBefore = document.getText(new vscode.Range(new vscode.Position(0, 0), position));
  return isHtml(document) ? isInsideHtmlClassContext(textBefore) : isInsideClassNameContext(textBefore);
}

/** Whether a color comes next: after `bg-`, `dark:text-`… */
function endsWithColorPrefix(line: string): boolean {
  return [...COLOR_PREFIXES].some((prefix) => line.endsWith(`${prefix}-`));
}

/** Every color of the theme, the project's own included. VS Code narrows the list as the user types. */
function colorItems(themeJson: string): vscode.CompletionItem[] {
  const colors = colorsOf(themeJson);
  const names = Object.keys(colors).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  return names.map((name) => {
    const color = colors[name]!;
    const hex = typeof color === 'string' ? color : color.light;
    const modes = typeof color === 'string' ? '' : ` (light: \`${color.light}\`, dark: \`${color.dark}\`)`;

    const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Color);
    item.detail = hex;
    item.documentation = new vscode.MarkdownString(`${colorSwatch(hex)} \`${hex}\`${modes}`);
    return item;
  });
}

/** Every variant and class, and the project's own `compose` names. */
function classItems(themeJson: string): vscode.CompletionItem[] {
  const cached = classItemsByTheme.get(themeJson);
  if (cached) return cached;

  const items: vscode.CompletionItem[] = [];
  for (const variant of MODIFIERS) {
    items.push(new vscode.CompletionItem(variant, vscode.CompletionItemKind.Keyword));
  }
  for (const utility of BASE_UTILITIES) {
    const item = new vscode.CompletionItem(utility, vscode.CompletionItemKind.Value);
    const css = describeToken(utility, themeJson);
    if (css !== null) item.detail = css;
    items.push(item);
  }
  for (const [name, classes] of Object.entries(composeOf(themeJson))) {
    const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Class);
    item.detail = classes;
    item.documentation = new vscode.MarkdownString(`\`compose\` in kbach.config.js:\n\n\`${classes}\``);
    item.sortText = `0${name}`; // the project's own names first
    items.push(item);
  }

  classItemsByTheme.set(themeJson, items);
  return items;
}
