import * as vscode from 'vscode';
import { buildColorReplacement, isArbitraryColorToken } from '../colorToken';
import { parseColorFromText } from '../colorValue';
import { describeToken } from '../engine';
import { writtenForm } from '../scanTokens';
import { classTokensIn, rangeOf } from './documents';
import { isKbachDocument } from './fileStatus';
import { themeOf } from './theme';

/**
 * VS Code's color picker, which rewrites the color in place: `bg-[#fff]` to `bg-[#ff0000]`.
 *
 * Only for colors in brackets. On a palette name (`bg-blue-6`) a drag would replace the name with
 * a hex; its swatch shows on hover instead.
 */
export class KbachColorProvider implements vscode.DocumentColorProvider {
  async provideDocumentColors(document: vscode.TextDocument): Promise<vscode.ColorInformation[]> {
    if (!isKbachDocument(document)) return [];

    const themeJson = await themeOf(document);
    const colors: vscode.ColorInformation[] = [];
    for (const { token, start, end } of classTokensIn(document)) {
      if (!isArbitraryColorToken(token)) continue;
      const css = describeToken(token, themeJson);
      const rgba = css === null ? null : parseColorFromText(css);
      if (!rgba) continue;

      const color = new vscode.Color(rgba.r / 255, rgba.g / 255, rgba.b / 255, rgba.a);
      colors.push(new vscode.ColorInformation(rangeOf(document, start, end), color));
    }
    return colors;
  }

  provideColorPresentations(color: vscode.Color, context: { document: vscode.TextDocument; range: vscode.Range }): vscode.ColorPresentation[] {
    const { document } = context;

    // VS Code passes the range from when the picker opened on every tick of a drag, but a new color
    // can change the class's length. So find the class again by where it starts.
    const start = document.offsetAt(context.range.start);
    const match = classTokensIn(document).find((m) => m.start === start);
    const range = match ? rangeOf(document, match.start, match.end) : context.range;
    // As written in place: inside a variant group a class doesn't repeat the group's variants.
    const written = match ? writtenForm(match.token, match) : document.getText(context.range);

    const rgba = { r: color.red * 255, g: color.green * 255, b: color.blue * 255, a: color.alpha };
    const replacement = buildColorReplacement(written, rgba);
    if (replacement === null) return [];

    const presentation = new vscode.ColorPresentation(replacement);
    presentation.textEdit = new vscode.TextEdit(range, replacement);
    return [presentation];
  }
}
