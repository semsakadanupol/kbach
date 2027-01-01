import * as vscode from 'vscode';
import { LANGUAGES } from './detectFile';
import { CODE_ACTION_KINDS, KbachCodeActionProvider } from './editor/codeActions';
import { KbachColorProvider } from './editor/colorPicker';
import { KbachCompletionProvider } from './editor/completion';
import { checkDocument } from './editor/diagnostics';
import { forgetDocument, forgetStatuses } from './editor/fileStatus';
import { KbachHoverProvider } from './editor/hover';
import { logInfo, openLog, showLog } from './editor/log';
import { forgetEverything, PROJECT_FILES, projectFileChanged } from './editor/projectFiles';
import { createStatusBar, updateStatusBar } from './editor/statusBar';
import { forgetStylesheet, readAllStylesheets, readStylesheet, STYLESHEETS } from './editor/stylesheets';
import { onConfigProblemsChanged } from './editor/theme';
import { TOGGLE_WEB_ONLY_WARNINGS, toggleWebOnlyWarnings } from './editor/webOnlyWarnings';

/** How long after the last keystroke a document is checked, in ms. */
const CHECK_DELAY = 300;

export function activate(context: vscode.ExtensionContext): void {
  const { subscriptions } = context;
  subscriptions.push(openLog(), createStatusBar());
  logInfo(`Kbach IntelliSense ${String(context.extension.packageJSON.version)} started`);

  subscriptions.push(
    vscode.languages.registerCompletionItemProvider(LANGUAGES, new KbachCompletionProvider()),
    vscode.languages.registerHoverProvider(LANGUAGES, new KbachHoverProvider()),
    vscode.languages.registerColorProvider(LANGUAGES, new KbachColorProvider()),
    vscode.languages.registerCodeActionsProvider(LANGUAGES, new KbachCodeActionProvider(), { providedCodeActionKinds: CODE_ACTION_KINDS }),
  );

  const checker = new Checker();
  subscriptions.push(
    checker,
    onConfigProblemsChanged(updateStatusBar),
    vscode.window.onDidChangeActiveTextEditor(updateStatusBar),
    vscode.workspace.onDidOpenTextDocument((document) => checker.schedule(document)),
    vscode.workspace.onDidChangeTextDocument(({ document }) => checker.schedule(document)),
    vscode.workspace.onDidCloseTextDocument((document) => {
      checker.forget(document);
      forgetDocument(document);
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!event.affectsConfiguration('kbach')) return;
      forgetStatuses();
      checker.scheduleAll();
      updateStatusBar();
    }),
  );

  watchProjectFiles(subscriptions, checker);
  watchStylesheets(subscriptions, checker);
  registerCommands(subscriptions, checker);

  checker.scheduleAll();
  updateStatusBar();
  void readAllStylesheets().then(() => checker.scheduleAll());
}

export function deactivate(): void {}

/** Checks documents a moment after they change, and shows what it finds. */
class Checker implements vscode.Disposable {
  private readonly diagnostics = vscode.languages.createDiagnosticCollection('kbach');
  /** One timer per document, so scheduling several doesn't cancel all but the last. */
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  schedule(document: vscode.TextDocument): void {
    this.cancel(document);
    const key = document.uri.toString();
    const timer = setTimeout(() => {
      this.timers.delete(key);
      void this.check(document);
    }, CHECK_DELAY);
    this.timers.set(key, timer);
  }

  scheduleAll(): void {
    vscode.workspace.textDocuments.forEach((document) => this.schedule(document));
  }

  forget(document: vscode.TextDocument): void {
    this.cancel(document);
    this.diagnostics.delete(document.uri);
  }

  dispose(): void {
    this.timers.forEach((timer) => clearTimeout(timer));
    this.diagnostics.dispose();
  }

  private async check(document: vscode.TextDocument): Promise<void> {
    await checkDocument(document, this.diagnostics);
    if (document === vscode.window.activeTextEditor?.document) updateStatusBar();
  }

  private cancel(document: vscode.TextDocument): void {
    const key = document.uri.toString();
    clearTimeout(this.timers.get(key));
    this.timers.delete(key);
  }
}

function watchProjectFiles(subscriptions: vscode.Disposable[], checker: Checker): void {
  const onChange = (uri: vscode.Uri) => {
    if (!projectFileChanged(uri)) return;
    checker.scheduleAll();
    updateStatusBar();
  };
  const watcher = vscode.workspace.createFileSystemWatcher(PROJECT_FILES);
  subscriptions.push(
    watcher,
    watcher.onDidCreate(onChange),
    watcher.onDidChange(onChange),
    watcher.onDidDelete(onChange),
    // Saves too: a file outside every workspace folder gets no watcher events. Both firing is fine.
    vscode.workspace.onDidSaveTextDocument((document) => onChange(document.uri)),
  );
}

function watchStylesheets(subscriptions: vscode.Disposable[], checker: Checker): void {
  const onChange = (uri: vscode.Uri) => {
    if (readStylesheet(uri)) checker.scheduleAll();
  };
  const onDelete = (uri: vscode.Uri) => {
    if (forgetStylesheet(uri)) checker.scheduleAll();
  };
  const watcher = vscode.workspace.createFileSystemWatcher(STYLESHEETS);
  subscriptions.push(watcher, watcher.onDidCreate(onChange), watcher.onDidChange(onChange), watcher.onDidDelete(onDelete));
}

function registerCommands(subscriptions: vscode.Disposable[], checker: Checker): void {
  // For a change the watchers can't see: reads everything from disk again.
  const restart = async () => {
    forgetEverything();
    await readAllStylesheets();
    checker.scheduleAll();
    updateStatusBar();
    logInfo('Restarted: configs, projects and stylesheets read again');
    vscode.window.setStatusBarMessage('Kbach restarted', 3000);
  };
  subscriptions.push(
    vscode.commands.registerCommand('kbach.showOutput', showLog),
    vscode.commands.registerCommand('kbach.restart', restart),
    vscode.commands.registerCommand(TOGGLE_WEB_ONLY_WARNINGS, toggleWebOnlyWarnings),
  );
}
