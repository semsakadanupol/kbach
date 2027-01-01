import * as vscode from 'vscode';
import { describeToken, resolveToken, shownRules } from '../engine';
import { splitRespectingBrackets } from '../scanTokens';
import { classTokensIn, rangeOf } from './documents';
import { isKbachDocument } from './fileStatus';
import { ownCssClasses } from './stylesheets';
import { colorSwatch, composeOf, themeOf } from './theme';

// A class's characters: VS Code's word pattern stops at `-`, `[`, `:`, `/`, `%` and `#`.
const CLASS_CHARACTERS = /[a-zA-Z0-9_\-[\]().,%/#:]+/;

const CSS_COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]+\)/;

export class KbachHoverProvider implements vscode.HoverProvider {
  async provideHover(document: vscode.TextDocument, position: vscode.Position): Promise<vscode.Hover | undefined> {
    if (!isKbachDocument(document)) return undefined;

    const found = classAt(document, position);
    if (!found) return undefined;
    const { name, range } = found;

    const themeJson = await themeOf(document);
    const css = describeToken(name, themeJson);
    if (css === null) {
      if (!ownCssClasses(document).has(name)) return undefined;
      return new vscode.Hover(new vscode.MarkdownString(`\`.${name}\`: a class from your own CSS, not Kbach's`), range);
    }

    const text = describeCompose(name, themeJson) ?? describeUtility(css);
    return new vscode.Hover(text, range);
  }
}

/** The class under the cursor. Inside a variant group it has the group's variants: `hover:(bg-blue-7)` is `hover:bg-blue-7`. */
function classAt(document: vscode.TextDocument, position: vscode.Position): { name: string; range: vscode.Range } | undefined {
  const offset = document.offsetAt(position);
  const match = classTokensIn(document).find(({ start, end }) => offset >= start && offset <= end);
  if (match) return { name: match.token, range: rangeOf(document, match.start, match.end) };

  const word = document.getWordRangeAtPosition(position, CLASS_CHARACTERS);
  return word && { name: document.getText(word), range: word };
}

/** A `compose` name from kbach.config.js: what it stands for, then whole rules, since their selectors are the point. */
function describeCompose(name: string, themeJson: string): vscode.MarkdownString | undefined {
  const withoutVariants = splitRespectingBrackets(name).pop()!.replace(/^!|!$/g, '');
  const classes = composeOf(themeJson)[withoutVariants];
  if (classes === undefined) return undefined;

  const rules = shownRules(resolveToken(name, themeJson)).map(({ rule }) => rule);
  const text = new vscode.MarkdownString();
  text.appendMarkdown(`**${withoutVariants}** (\`compose\` in kbach.config.js): \`${classes}\``);
  text.appendCodeblock(rules.join('\n'), 'css');
  return text;
}

function describeUtility(css: string): vscode.MarkdownString {
  const text = new vscode.MarkdownString();
  const color = CSS_COLOR.exec(css);
  if (color) text.appendMarkdown(`${colorSwatch(color[0])} `);
  text.appendCodeblock(css, 'css');
  return text;
}
