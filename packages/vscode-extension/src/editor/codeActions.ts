import * as vscode from 'vscode';
import { groupVariantAt, removeClassAt, ungroupAt, type TextEdit } from '../classActions';
import { splitTokensWithOffsets, type ClassString } from '../scanTokens';
import { CONFLICT, findProblems, WEB_ONLY } from './diagnostics';
import { classStringAt, rangeOf } from './documents';
import { isKbachDocument } from './fileStatus';
import { TOGGLE_WEB_ONLY_WARNINGS } from './webOnlyWarnings';

const { QuickFix, RefactorRewrite, SourceFixAll } = vscode.CodeActionKind;
const FIX_ALL = SourceFixAll.append('kbach');

export const CODE_ACTION_KINDS = [QuickFix, RefactorRewrite, FIX_ALL];

/** The lightbulb: fixes for Kbach's warnings, and grouping or ungrouping variants at the cursor. */
export class KbachCodeActionProvider implements vscode.CodeActionProvider {
  async provideCodeActions(document: vscode.TextDocument, range: vscode.Range, context: vscode.CodeActionContext): Promise<vscode.CodeAction[]> {
    const { only } = context;
    // on save, or from "Source Action…"
    if (only?.contains(FIX_ALL)) return fixAll(document);
    if (only && !only.contains(QuickFix) && !only.contains(RefactorRewrite)) return [];
    if (!isKbachDocument(document)) return [];

    return [...variantGroupActions(document, range.start), ...quickFixes(document, context.diagnostics)];
  }
}

/** `hover:a hover:b` to `hover:(a b)`, and back. */
function variantGroupActions(document: vscode.TextDocument, position: vscode.Position): vscode.CodeAction[] {
  const offset = document.offsetAt(position);
  const classString = classStringAt(document, offset);
  if (!classString) return [];

  const actions: vscode.CodeAction[] = [];
  const grouped = groupVariantAt(classString.text, offset - classString.start);
  if (grouped) {
    const title = `Group the ${grouped.count} "${grouped.variant}:" classes into ${grouped.variant}:(…)`;
    actions.push(editAction(document, classString, title, RefactorRewrite, grouped.edit));
  }
  const ungrouped = ungroupAt(classString.text, offset - classString.start);
  if (ungrouped) {
    const title = `Ungroup ${ungrouped.prefix}(…) into separate classes`;
    actions.push(editAction(document, classString, title, RefactorRewrite, ungrouped.edit));
  }
  return actions;
}

function quickFixes(document: vscode.TextDocument, diagnostics: readonly vscode.Diagnostic[]): vscode.CodeAction[] {
  const actions: vscode.CodeAction[] = [];
  let offersToggle = false;

  for (const diagnostic of diagnostics) {
    if (diagnostic.source !== 'kbach' || typeof diagnostic.code !== 'string') continue;

    let action: vscode.CodeAction | undefined;
    if (diagnostic.code === CONFLICT) {
      action = removeConflict(document, diagnostic);
    } else if (diagnostic.code === WEB_ONLY) {
      // Once is enough: it changes a setting, not this class.
      if (offersToggle) continue;
      offersToggle = true;
      action = turnOffWebOnlyWarnings(document);
    } else {
      action = replaceWith(document, diagnostic.range, diagnostic.code);
    }

    if (action) {
      action.diagnostics = [diagnostic];
      actions.push(action);
    }
  }
  return actions;
}

function removeConflict(document: vscode.TextDocument, diagnostic: vscode.Diagnostic): vscode.CodeAction | undefined {
  const offset = document.offsetAt(diagnostic.range.start);
  const classString = classStringAt(document, offset);
  if (!classString) return undefined;

  const start = offset - classString.start;
  const end = document.offsetAt(diagnostic.range.end) - classString.start;
  // The whole class, `md:px-8`, where only `px-8` is written inside md:(…).
  const whole = splitTokensWithOffsets(classString.text, 0).find((match) => match.start === start)?.token;
  const name = whole ?? classString.text.slice(start, end);
  return editAction(document, classString, `Remove "${name}"`, QuickFix, removeClassAt(classString.text, start, end));
}

function turnOffWebOnlyWarnings(document: vscode.TextDocument): vscode.CodeAction {
  const action = new vscode.CodeAction('Turn off web-only warnings in this workspace', QuickFix);
  action.command = { command: TOGGLE_WEB_ONLY_WARNINGS, title: action.title, arguments: [document.uri] };
  return action;
}

function replaceWith(document: vscode.TextDocument, range: vscode.Range, suggestion: string): vscode.CodeAction {
  const action = new vscode.CodeAction(`Replace with "${suggestion}"`, QuickFix);
  action.edit = new vscode.WorkspaceEdit();
  action.edit.replace(document.uri, range, suggestion);
  action.isPreferred = true;
  return action;
}

/**
 * Replaces every unknown class that has a suggestion. It runs on save with
 * `"editor.codeActionsOnSave": { "source.fixAll.kbach": "explicit" }`. Conflicts are left alone:
 * which of the two to keep is the user's choice.
 */
async function fixAll(document: vscode.TextDocument): Promise<vscode.CodeAction[]> {
  if (!isKbachDocument(document)) return [];

  const problems = (await findProblems(document)) ?? [];
  const fixable = problems.filter(({ rule, code }) => rule === 'unknownClass' && code);
  if (fixable.length === 0) return [];

  const classes = fixable.length === 1 ? 'class' : 'classes';
  const action = new vscode.CodeAction(`Fix ${fixable.length} unknown Kbach ${classes}`, FIX_ALL);
  action.edit = new vscode.WorkspaceEdit();
  for (const { range, code } of fixable) action.edit.replace(document.uri, range, code!);
  return [action];
}

/** An action that makes one edit inside a class string. */
function editAction(document: vscode.TextDocument, classString: ClassString, title: string, kind: vscode.CodeActionKind, edit: TextEdit): vscode.CodeAction {
  const range = rangeOf(document, classString.start + edit.start, classString.start + edit.end);
  const action = new vscode.CodeAction(title, kind);
  action.edit = new vscode.WorkspaceEdit();
  action.edit.replace(document.uri, range, edit.newText);
  return action;
}
