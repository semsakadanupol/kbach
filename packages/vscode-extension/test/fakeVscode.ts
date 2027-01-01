// The part of VS Code's API the extension uses, in memory, so its providers can run in a test.
// A test opens documents with openDocument() and reads what the extension registered in `editor`.
type Listener = (event: any) => void;

export class Position {
  constructor(public line: number, public character: number) {}
}
export class Range {
  constructor(public start: Position, public end: Position) {}
}
export class CompletionItem {
  detail?: string;
  documentation?: unknown;
  sortText?: string;
  constructor(public label: string, public kind: number) {}
}
export const CompletionItemKind = { Keyword: 1, Value: 2, Class: 3, Color: 4 };
export class MarkdownString {
  constructor(public value = '') {}
  appendMarkdown(text: string) { this.value += text; }
  appendText(text: string) { this.value += text; }
  appendCodeblock(code: string, language: string) { this.value += `\n\`\`\`${language}\n${code}\n\`\`\`\n`; }
}
export class Hover {
  constructor(public contents: MarkdownString, public range: Range) {}
}
export class Color {
  constructor(public red: number, public green: number, public blue: number, public alpha: number) {}
}
export class ColorInformation {
  constructor(public range: Range, public color: Color) {}
}
export class ColorPresentation {
  textEdit?: TextEdit;
  constructor(public label: string) {}
}
export class TextEdit {
  constructor(public range: Range, public newText: string) {}
}
export class WorkspaceEdit {
  edits: { range: Range; newText: string }[] = [];
  replace(_uri: unknown, range: Range, newText: string) { this.edits.push({ range, newText }); }
}
export class Diagnostic {
  source?: string;
  code?: string;
  constructor(public range: Range, public message: string, public severity: number) {}
}
export const DiagnosticSeverity = { Error: 0, Warning: 1, Information: 2, Hint: 3 };
class Kind {
  constructor(public value: string) {}
  append(part: string) { return new Kind(`${this.value}.${part}`); }
  contains(other: Kind) { return other.value === this.value || other.value.startsWith(this.value + '.'); }
}
export const CodeActionKind = { QuickFix: new Kind('quickfix'), RefactorRewrite: new Kind('refactor.rewrite'), SourceFixAll: new Kind('source.fixAll') };
export class CodeAction {
  edit?: WorkspaceEdit;
  command?: { command: string; title: string; arguments?: unknown[] };
  diagnostics?: Diagnostic[];
  isPreferred?: boolean;
  constructor(public title: string, public kind: Kind) {}
}
export class ThemeColor {
  constructor(public id: string) {}
}
export class EventEmitter {
  private listeners: Listener[] = [];
  event = (listener: Listener) => { this.listeners.push(listener); return { dispose() {} }; };
  fire(event?: unknown) { this.listeners.forEach((listener) => listener(event)); }
}
export const StatusBarAlignment = { Left: 1, Right: 2 };
export const ConfigurationTarget = { Global: 1, Workspace: 2, WorkspaceFolder: 3 };

/** What the extension registered and showed, and the events a test can fire. */
export const editor = {
  completion: undefined as any,
  hover: undefined as any,
  colors: undefined as any,
  codeActions: undefined as any,
  statusItem: { hide() { this.visible = false; }, show() { this.visible = true; }, visible: false } as any,
  diagnostics: new Map<string, Diagnostic[]>(),
  commands: new Map<string, (...args: any[]) => unknown>(),
  log: [] as string[],
  messages: [] as string[],
  settings: {} as Record<string, unknown>,
  stylesheets: [] as string[],
  activeEditorChanged: new EventEmitter(),
  settingsChanged: new EventEmitter(),
  opened: new EventEmitter(),
  changed: new EventEmitter(),
  closed: new EventEmitter(),
  saved: new EventEmitter(),
};

export const Uri = {
  file: (fsPath: string) => ({ scheme: 'file', fsPath, toString: () => 'file://' + fsPath }),
};

const LANGUAGE_BY_EXTENSION: Record<string, string> = { tsx: 'typescriptreact', jsx: 'javascriptreact', html: 'html', md: 'markdown' };

function makeDocument(fsPath: string, text: string) {
  const document = {
    uri: Uri.file(fsPath),
    languageId: LANGUAGE_BY_EXTENSION[fsPath.split('.').pop()!],
    version: 1,
    isClosed: false,
    text,
    getText: (range?: Range) => (range ? document.text.slice(document.offsetAt(range.start), document.offsetAt(range.end)) : document.text),
    lineAt: (line: number) => ({ text: document.text.split('\n')[line] }),
    offsetAt: (at: Position) => document.text.split('\n').slice(0, at.line).reduce((sum, line) => sum + line.length + 1, 0) + at.character,
    positionAt(offset: number) {
      const before = document.text.slice(0, offset).split('\n');
      return new Position(before.length - 1, before[before.length - 1]!.length);
    },
    getWordRangeAtPosition(at: Position, pattern: RegExp) {
      for (const word of document.lineAt(at.line).text!.matchAll(new RegExp(pattern, 'g'))) {
        if (word.index <= at.character && at.character <= word.index + word[0].length) {
          return new Range(new Position(at.line, word.index), new Position(at.line, word.index + word[0].length));
        }
      }
      return undefined;
    },
  };
  return document;
}
export type FakeDocument = ReturnType<typeof makeDocument>;

/** Opens a file in the editor, as the one on screen. */
export function openDocument(fsPath: string, text: string): FakeDocument {
  const document = makeDocument(fsPath, text);
  workspace.textDocuments.push(document);
  window.activeTextEditor = { document };
  editor.opened.fire(document);
  editor.activeEditorChanged.fire();
  return document;
}

const disposable = { dispose() {} };

export const window = {
  activeTextEditor: undefined as { document: FakeDocument } | undefined,
  createOutputChannel: () => ({
    info: (line: string) => editor.log.push(`info ${line}`),
    error: (line: string) => editor.log.push(`error ${line}`),
    show: () => editor.log.push('shown'),
    dispose() {},
  }),
  createStatusBarItem: () => editor.statusItem,
  setStatusBarMessage: (message: string) => editor.messages.push(message),
  showInformationMessage: async (message: string) => void editor.messages.push(message),
  showWarningMessage: async (message: string) => void editor.messages.push(message),
  onDidChangeActiveTextEditor: editor.activeEditorChanged.event,
};

export const workspace = {
  workspaceFolders: undefined as { uri: ReturnType<typeof Uri.file> }[] | undefined,
  textDocuments: [] as FakeDocument[],
  getConfiguration: (section: string) => ({
    get: (name: string, fallback?: unknown) => editor.settings[`${section}.${name}`] ?? fallback,
    inspect: (name: string) => ({ key: name, workspaceValue: editor.settings[`${section}.${name}`] }),
    update: async (name: string, value: unknown) => void (editor.settings[`${section}.${name}`] = value),
  }),
  getWorkspaceFolder: () => workspace.workspaceFolders?.[0],
  asRelativePath: (fsPath: string) => fsPath.slice((workspace.workspaceFolders?.[0]?.uri.fsPath.length ?? -1) + 1).replace(/\\/g, '/'),
  findFiles: async () => editor.stylesheets.map(Uri.file),
  createFileSystemWatcher: () => ({ ...disposable, onDidCreate: () => disposable, onDidChange: () => disposable, onDidDelete: () => disposable }),
  onDidOpenTextDocument: editor.opened.event,
  onDidChangeTextDocument: editor.changed.event,
  onDidCloseTextDocument: editor.closed.event,
  onDidSaveTextDocument: editor.saved.event,
  onDidChangeConfiguration: editor.settingsChanged.event,
};

export const languages = {
  match: ({ pattern }: { pattern: string }, document: FakeDocument) => (document.uri.fsPath.includes(pattern) ? 10 : 0),
  registerCompletionItemProvider: (_: unknown, provider: unknown) => ((editor.completion = provider), disposable),
  registerHoverProvider: (_: unknown, provider: unknown) => ((editor.hover = provider), disposable),
  registerColorProvider: (_: unknown, provider: unknown) => ((editor.colors = provider), disposable),
  registerCodeActionsProvider: (_: unknown, provider: unknown) => ((editor.codeActions = provider), disposable),
  createDiagnosticCollection: () => ({
    set: (uri: { fsPath: string }, list: Diagnostic[]) => editor.diagnostics.set(uri.fsPath, list),
    delete: (uri: { fsPath: string }) => editor.diagnostics.delete(uri.fsPath),
    dispose() {},
  }),
};

export const commands = {
  registerCommand: (name: string, run: (...args: any[]) => unknown) => (editor.commands.set(name, run), disposable),
};
