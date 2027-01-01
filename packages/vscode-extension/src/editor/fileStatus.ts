import * as vscode from 'vscode';
import * as path from 'node:path';
import { clearDetectionCache, detectFile, LANGUAGES, type FileStatus } from '../detectFile';
import { isReactNativeProject } from '../nativeUnsupported';
import { logInfo, shortPath } from './log';

/** Each open document's status, for its version: a file's own import can switch it on. */
const statusCache = new Map<string, { version: number; status: FileStatus }>();

/** The last status logged per document, so the log says each change once. */
const loggedStatus = new Map<string, string>();

/** Per folder: finding the package.json reads the disk, and this is asked on every check. */
const reactNativeFolders = new Map<string, boolean>();

function computeStatus(document: vscode.TextDocument): FileStatus {
  const settings = vscode.workspace.getConfiguration('kbach', document.uri);
  if (!settings.get<boolean>('enable', true)) {
    return { active: false, reason: 'Turned off by kbach.enable' };
  }

  const excluded = settings.get<string[]>('exclude', []);
  if (excluded.some((pattern) => vscode.languages.match({ pattern }, document) > 0)) {
    return { active: false, reason: 'Matched by kbach.exclude' };
  }

  const fsPath = document.uri.scheme === 'file' ? document.uri.fsPath : null;
  const workspaceFolders = vscode.workspace.workspaceFolders ?? [];
  return detectFile(fsPath, document.languageId, document.getText(), {
    always: settings.get<string>('detect') === 'always',
    stopAt: workspaceFolders.map((folder) => folder.uri.fsPath),
  });
}

function logStatus(document: vscode.TextDocument, status: FileStatus): void {
  if (!LANGUAGES.includes(document.languageId)) return;

  const source = status.source ? ` (${shortPath(status.source)})` : '';
  const line = `${status.active ? 'on' : 'off'}: ${status.reason}${source}`;
  const key = document.uri.toString();
  if (loggedStatus.get(key) === line) return;

  loggedStatus.set(key, line);
  const name = document.uri.scheme === 'file' ? shortPath(document.uri.fsPath) : key;
  logInfo(`${name}: ${line}`);
}

/** Whether the extension works in this document, and why: detectFile.ts, plus the settings. */
export function fileStatus(document: vscode.TextDocument): FileStatus {
  const key = document.uri.toString();
  const cached = statusCache.get(key);
  if (cached?.version === document.version) return cached.status;

  const status = computeStatus(document);
  statusCache.set(key, { version: document.version, status });
  logStatus(document, status);
  return status;
}

export function isKbachDocument(document: vscode.TextDocument): boolean {
  return fileStatus(document).active;
}

export function isInReactNativeProject(document: vscode.TextDocument): boolean {
  if (document.uri.scheme !== 'file') return false;

  // The file's own folder: in a monorepo the workspace folder is the root, which isn't the app.
  const folder = path.dirname(document.uri.fsPath);
  let isReactNative = reactNativeFolders.get(folder);
  if (isReactNative === undefined) {
    isReactNative = isReactNativeProject(folder);
    reactNativeFolders.set(folder, isReactNative);
  }
  return isReactNative;
}

/** The settings changed: ask again for every document. */
export function forgetStatuses(): void {
  statusCache.clear();
}

/** A package.json or a config was added, edited or removed: any file's answer may have changed. */
export function forgetDetection(): void {
  clearDetectionCache();
  statusCache.clear();
}

export function forgetReactNativeFolders(): void {
  reactNativeFolders.clear();
}

export function forgetLoggedStatuses(): void {
  loggedStatus.clear();
}

export function forgetDocument(document: vscode.TextDocument): void {
  const key = document.uri.toString();
  statusCache.delete(key);
  loggedStatus.delete(key);
}
