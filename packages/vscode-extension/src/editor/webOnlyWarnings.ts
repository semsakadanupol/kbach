// The warnings on classes React Native can't show, and the command that turns them off and on.
import * as vscode from 'vscode';
import { toggleNativeLevel } from '../nativeUnsupported';
import { logInfo } from './log';

export const TOGGLE_WEB_ONLY_WARNINGS = 'kbach.toggleNativeWarnings';

/**
 * Turns the warnings off or on for the workspace, or for the folder if the folder sets them. With
 * nothing open there is no workspace, so it changes the user's own settings.
 */
export async function toggleWebOnlyWarnings(uri?: vscode.Uri): Promise<void> {
  const config = vscode.workspace.getConfiguration('kbach.lint', uri ?? vscode.window.activeTextEditor?.document.uri);
  const levels = config.inspect<string>('nativeUnsupported') ?? { key: '' };
  const hasWorkspace = Boolean(vscode.workspace.workspaceFolders?.length);
  const next = toggleNativeLevel(hasWorkspace ? levels : { globalValue: levels.globalValue });

  let target = vscode.ConfigurationTarget.Workspace;
  let where = 'in this workspace';
  if (!hasWorkspace) {
    target = vscode.ConfigurationTarget.Global;
    where = 'everywhere';
  } else if (next.level === 'workspaceFolder') {
    target = vscode.ConfigurationTarget.WorkspaceFolder;
    where = 'in this folder';
  }
  await config.update('nativeUnsupported', next.value, target);

  const [state, opposite] = next.on ? ['on', 'off'] : ['off', 'on'];
  logInfo(`Web-only warnings turned ${state} ${where}`);
  void vscode.window.showInformationMessage(
    `Kbach: web-only warnings are ${state} ${where}. "Kbach: Toggle Web-Only Warnings" turns them ${opposite} again.`,
  );
}
