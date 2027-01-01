// Small helpers for finding classes in an open document.
import * as vscode from 'vscode';
import { documentKind, scanClassStrings, scanClassTokens, type ClassString } from '../scanTokens';

export function isHtml(document: vscode.TextDocument): boolean {
  return documentKind(document.languageId) === 'html';
}

export function rangeOf(document: vscode.TextDocument, start: number, end: number): vscode.Range {
  return new vscode.Range(document.positionAt(start), document.positionAt(end));
}

/** Every class in the document, with where it is. */
export function classTokensIn(document: vscode.TextDocument) {
  return scanClassTokens(document.getText(), documentKind(document.languageId));
}

/** Every class string (`className="…"`) in the document, quotes excluded. */
export function classStringsIn(document: vscode.TextDocument): ClassString[] {
  return scanClassStrings(document.getText(), documentKind(document.languageId));
}

export function classStringAt(document: vscode.TextDocument, offset: number): ClassString | undefined {
  return classStringsIn(document).find(({ start, text }) => offset >= start && offset <= start + text.length);
}
