import * as vscode from 'vscode';

/** The "Kbach" output channel: what was detected, and what failed. */
let channel: vscode.LogOutputChannel | undefined;

export function openLog(): vscode.LogOutputChannel {
  channel = vscode.window.createOutputChannel('Kbach', { log: true });
  return channel;
}

export function logInfo(message: string): void {
  channel?.info(message);
}

export function logError(message: string): void {
  channel?.error(message);
}

export function showLog(): void {
  channel?.show();
}

/** A path as the reader knows it: relative to its workspace folder. */
export function shortPath(fsPath: string): string {
  const folderCount = vscode.workspace.workspaceFolders?.length ?? 0;
  return vscode.workspace.asRelativePath(fsPath, folderCount > 1);
}
