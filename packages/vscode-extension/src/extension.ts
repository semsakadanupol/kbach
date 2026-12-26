import * as vscode from 'vscode';
import * as path from 'node:path';
import { MODIFIERS, BASE_UTILITIES, COLOR_PREFIXES } from '@kbach/react/tools';
import { isKnownToken, describeToken, suggestFromEngine, resolveThemeJsonForDir, resolveHtmlThemeJson, invalidateThemeJsonForRoot, invalidateAllThemes, resolveToken, shownRules, DEFAULT_THEME_JSON, WEB_DEFAULT_THEME_JSON } from './engine';
import { rootsDependingOn } from './kbachConfigLoader';
import { scanClassTokens, scanClassStrings, splitTokensWithOffsets, splitRespectingBrackets, writtenForm, documentKind, type ClassString } from './scanTokens';
import { findConflicts, conflictMessage } from './conflicts';
import { groupVariantAt, ungroupAt, removeClassAt, type TextEdit } from './classActions';
import { isInsideClassNameContext, isInsideHtmlClassContext } from './completionContext';
import { suggestCorrection } from './suggestCorrection';
import { parseColorFromText } from './colorValue';
import { buildColorReplacement, isArbitraryColorToken } from './colorToken';
import { isReactNativeProject, nativeUnsupportedReason, toggleNativeLevel } from './nativeUnsupported';
import { findProjectRoot } from './projectRoot';
import { CONFIG_FILES, LANGUAGES, SKIPPED_DIRS, clearDetectionCache, detectFile, isInSkippedDir, type FileStatus } from './detectFile';
import { classesInCss, isUserStylesheet, pageCssClasses } from './userCss';
import { readFileSync } from 'node:fs';
import type { ColorEntry } from './defaultTheme';

/** The "Kbach" output channel: what was detected, and what failed. */
let log: vscode.LogOutputChannel | undefined;

// A class's characters: VS Code's word pattern stops at `-`, `[`, `:`, `/`, `%` and `#`.
const TOKEN_CHAR_RE = /[a-zA-Z0-9_\-[\]().,%/#:]+/;

/** `undefined` if the text right before the cursor doesn't end in a known color-utility prefix (`bg-`, `dark:text-`, ...). */
function colorPrefixBeforeCursor(linePrefix: string): string | undefined {
  for (const prefix of COLOR_PREFIXES) {
    if (linePrefix.endsWith(`${prefix}-`)) return prefix;
  }
  return undefined;
}

function colorSwatchMarkdown(hex: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='14' height='14'><rect width='14' height='14' fill='${hex}' stroke='#888' stroke-width='1'/></svg>`;
  const dataUri = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return `![swatch](${dataUri})`;
}

/** Caches keyed by the theme JSON itself, so every project with the same theme shares one entry. */
const parsedColorsCache = new Map<string, Record<string, ColorEntry>>();

function getThemeColors(themeJson: string): Record<string, ColorEntry> {
  let colors = parsedColorsCache.get(themeJson);
  if (!colors) {
    colors = (JSON.parse(themeJson) as { colors: Record<string, ColorEntry> }).colors;
    parsedColorsCache.set(themeJson, colors);
  }
  return colors;
}

function colorEntryHex(entry: ColorEntry): string {
  return typeof entry === 'string' ? entry : entry.light;
}

/**
 * Config files that failed to load, by project root (or `html:<page>`), with the error. Shown in the
 * status bar; the popup comes once, until the file changes.
 */
const configProblems = new Map<string, string>();

function reportConfigProblem(key: string, what: string, err: unknown): void {
  if (configProblems.has(key)) return;
  const message = err instanceof Error ? err.message : String(err);
  configProblems.set(key, message);
  log?.error(`${what} didn't load, so the default theme is used: ${message}`);
  updateStatusBar();
  void vscode.window.showWarningMessage(`Kbach: ${what} didn't load, so the default theme is used. ${message}`, 'Show Output').then((choice) => {
    if (choice) log?.show();
  });
}

/** The key of the config a document uses, for `configProblems`. */
function configKey(document: vscode.TextDocument): string | null {
  if (document.uri.scheme !== 'file') return null;
  if (documentKind(document.languageId) === 'html') return 'html:' + document.uri.fsPath;
  return findProjectRoot(path.dirname(document.uri.fsPath));
}

/**
 * The theme for a document: its project's merged theme, or the default. A config that fails to load
 * is reported here, once per root, since engine.ts can't show messages.
 */
async function resolveEffectiveThemeJson(document: vscode.TextDocument): Promise<string> {
  const html = documentKind(document.languageId) === 'html';
  if (document.uri.scheme !== 'file') return html ? WEB_DEFAULT_THEME_JSON : DEFAULT_THEME_JSON;
  const startDir = path.dirname(document.uri.fsPath);
  try {
    if (html) {
      const json = await resolveHtmlThemeJson(document.getText(), document.uri.fsPath);
      // working again: a later failure warns again
      if (configProblems.delete('html:' + document.uri.fsPath)) updateStatusBar();
      return json;
    }
    return await resolveThemeJsonForDir(startDir);
  } catch (err) {
    if (html) {
      reportConfigProblem('html:' + document.uri.fsPath, `${path.basename(document.uri.fsPath)}'s window.kbachConfig`, err);
      return WEB_DEFAULT_THEME_JSON;
    }
    const root = findProjectRoot(startDir);
    if (root) reportConfigProblem(root, shortPath(path.join(root, 'kbach.config.js')), err);
    return DEFAULT_THEME_JSON;
  }
}

// Completions, built once per theme: each one asks the engine, and there are thousands.
const staticCompletionItemsCache = new Map<string, vscode.CompletionItem[]>();

/** The theme's `compose` map (name -> classes), {} without one. */
function composeOf(themeJson: string): Record<string, string> {
  try {
    const compose = (JSON.parse(themeJson) as { compose?: Record<string, string> }).compose;
    return compose && typeof compose === 'object' ? compose : {};
  } catch {
    return {};
  }
}

function buildStaticCompletionItems(themeJson: string): vscode.CompletionItem[] {
  const cached = staticCompletionItemsCache.get(themeJson);
  if (cached) return cached;
  const items: vscode.CompletionItem[] = [];
  for (const modifier of MODIFIERS) {
    items.push(new vscode.CompletionItem(modifier, vscode.CompletionItemKind.Keyword));
  }
  for (const utility of BASE_UTILITIES) {
    const item = new vscode.CompletionItem(utility, vscode.CompletionItemKind.Value);
    const description = describeToken(utility, themeJson);
    if (description !== null) item.detail = description;
    items.push(item);
  }
  // the project's own compose names (kbach.config.js), each showing what it stands for
  for (const [name, classes] of Object.entries(composeOf(themeJson))) {
    const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Class);
    item.detail = classes;
    item.documentation = new vscode.MarkdownString(`\`compose\` in kbach.config.js:\n\n\`${classes}\``);
    item.sortText = `0${name}`;
    items.push(item);
  }
  staticCompletionItemsCache.set(themeJson, items);
  return items;
}

class KbachCompletionProvider implements vscode.CompletionItemProvider {
  async provideCompletionItems(document: vscode.TextDocument, position: vscode.Position): Promise<vscode.CompletionItem[]> {
    if (!isKbachDocument(document)) return [];
    const linePrefix = document.lineAt(position.line).text.slice(0, position.character);
    const textBeforeCursor = document.getText(new vscode.Range(new vscode.Position(0, 0), position));
    const inClass = documentKind(document.languageId) === 'html' ? isInsideHtmlClassContext(textBeforeCursor) : isInsideClassNameContext(textBeforeCursor);
    if (!inClass) return [];

    const themeJson = await resolveEffectiveThemeJson(document);

    const colorPrefix = colorPrefixBeforeCursor(linePrefix);
    if (colorPrefix) {
      // Every color of this document's theme, the project's own included, as one list; VS Code's
      // filter narrows it as the user types.
      const colors = getThemeColors(themeJson);
      const items: vscode.CompletionItem[] = [];
      for (const name of Object.keys(colors).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
        const entry = colors[name]!;
        const hex = colorEntryHex(entry);
        const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Color);
        item.detail = hex;
        const modeNote = typeof entry === 'string' ? '' : ` (light: \`${entry.light}\`, dark: \`${entry.dark}\`)`;
        item.documentation = new vscode.MarkdownString(`${colorSwatchMarkdown(hex)} \`${hex}\`${modeNote}`);
        items.push(item);
      }
      return items;
    }

    return buildStaticCompletionItems(themeJson);
  }
}

class KbachHoverProvider implements vscode.HoverProvider {
  async provideHover(document: vscode.TextDocument, position: vscode.Position): Promise<vscode.Hover | undefined> {
    if (!isKbachDocument(document)) return undefined;
    // the class under the cursor as the scanner reads it: inside a variant group, with the group's
    // variants (`hover:(bg-blue-7)` hovers as hover:bg-blue-7); else the word there
    const offset = document.offsetAt(position);
    const inClass = scanClassTokens(document.getText(), documentKind(document.languageId)).find((m) => offset >= m.start && offset <= m.end);
    const range = inClass ? new vscode.Range(document.positionAt(inClass.start), document.positionAt(inClass.end)) : document.getWordRangeAtPosition(position, TOKEN_CHAR_RE);
    if (!range) return undefined;
    const token = inClass ? inClass.token : document.getText(range);
    const themeJson = await resolveEffectiveThemeJson(document);
    const description = describeToken(token, themeJson);
    if (description === null) {
      // not Kbach's, but the project's own CSS defines it: say so, rather than nothing
      return ownCssClasses(document).has(token) ? new vscode.Hover(new vscode.MarkdownString(`\`.${token}\`: a class from your own CSS, not Kbach's`), range) : undefined;
    }

    // a compose name (kbach.config.js): what it stands for, then its rules whole, since their
    // selectors (`:hover`, `.dark …`, `@media`) are the point
    const bare = splitRespectingBrackets(token).pop()!.replace(/^!|!$/g, '');
    const composed = composeOf(themeJson)[bare];
    if (composed !== undefined) {
      const markdown = new vscode.MarkdownString();
      markdown.appendMarkdown(`**${bare}** (\`compose\` in kbach.config.js): \`${composed}\``);
      markdown.appendCodeblock(shownRules(resolveToken(token, themeJson)).map((r) => r.rule).join('\n'), 'css');
      return new vscode.Hover(markdown, range);
    }

    const markdown = new vscode.MarkdownString();
    const colorMatch = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]+\)/.exec(description);
    if (colorMatch) markdown.appendMarkdown(`${colorSwatchMarkdown(colorMatch[0])} `);
    markdown.appendCodeblock(description, 'css');
    return new vscode.Hover(markdown, range);
  }
}

/**
 * VS Code's color picker. A picked color rewrites the class to an arbitrary one (`bg-[#fff]` ->
 * `bg-[#ff0000]`), keeping its variants (colorToken.ts).
 *
 * Only for arbitrary colors: for a palette name (`bg-blue-6`) a drag on the picker would replace
 * the name with a hex. Its swatch still shows on hover.
 */
class KbachColorProvider implements vscode.DocumentColorProvider {
  async provideDocumentColors(document: vscode.TextDocument): Promise<vscode.ColorInformation[]> {
    if (!isKbachDocument(document)) return [];
    const themeJson = await resolveEffectiveThemeJson(document);
    const results: vscode.ColorInformation[] = [];
    for (const match of scanClassTokens(document.getText(), documentKind(document.languageId))) {
      if (!isArbitraryColorToken(match.token)) continue;
      const description = describeToken(match.token, themeJson);
      if (description === null) continue;
      const rgba = parseColorFromText(description);
      if (rgba === null) continue;
      const range = new vscode.Range(document.positionAt(match.start), document.positionAt(match.end));
      results.push(new vscode.ColorInformation(range, new vscode.Color(rgba.r / 255, rgba.g / 255, rgba.b / 255, rgba.a)));
    }
    return results;
  }

  provideColorPresentations(color: vscode.Color, context: { document: vscode.TextDocument; range: vscode.Range }): vscode.ColorPresentation[] {
    const rgba = { r: color.red * 255, g: color.green * 255, b: color.blue * 255, a: color.alpha };

    // Read the class again from the document, not from `context.range`: VS Code passes the range
    // from when the picker opened on every tick of a drag, and a new color can change the class's
    // length. The `textEdit` below targets the range found here.
    const anchorOffset = context.document.offsetAt(context.range.start);
    const liveMatch = scanClassTokens(context.document.getText(), documentKind(context.document.languageId)).find((m) => m.start === anchorOffset);
    const token = liveMatch ? liveMatch.token : context.document.getText(context.range);
    const range = liveMatch
      ? new vscode.Range(context.document.positionAt(liveMatch.start), context.document.positionAt(liveMatch.end))
      : context.range;

    // (inside a variant group the text carries no variants of its own: the replacement doesn't either)
    const replacement = buildColorReplacement(liveMatch ? writtenForm(token, liveMatch) : token, rgba);
    if (replacement === null) return [];
    const presentation = new vscode.ColorPresentation(replacement);
    presentation.textEdit = new vscode.TextEdit(range, replacement);
    return [presentation];
  }
}

/** `diagnostic.code` of a conflict (two classes setting the same CSS, conflicts.ts): never a typo suggestion. */
const CONFLICT_CODE = 'kbach-conflict';

const FIX_ALL = vscode.CodeActionKind.SourceFixAll.append('kbach');

/** The class string (scanTokens.ts) the offset is in, quotes excluded. */
function classStringAt(document: vscode.TextDocument, offset: number): ClassString | undefined {
  return scanClassStrings(document.getText(), documentKind(document.languageId)).find((s) => offset >= s.start && offset <= s.start + s.text.length);
}

function editAction(document: vscode.TextDocument, s: ClassString, title: string, kind: vscode.CodeActionKind, edit: TextEdit): vscode.CodeAction {
  const action = new vscode.CodeAction(title, kind);
  action.edit = new vscode.WorkspaceEdit();
  const range = new vscode.Range(document.positionAt(s.start + edit.start), document.positionAt(s.start + edit.end));
  action.edit.replace(document.uri, range, edit.newText);
  return action;
}

// A class React Native can't show: its diagnostic's code, and the command that turns them off and on
const NATIVE_CODE = 'native-unsupported';
const TOGGLE_NATIVE = 'kbach.toggleNativeWarnings';

/**
 * Turns the web-only warnings off, or back on, for the workspace (or the folder, if the folder
 * sets them), and says which. With no folder open there is no workspace: the user's settings.
 */
async function toggleNativeWarnings(uri?: vscode.Uri): Promise<void> {
  const config = vscode.workspace.getConfiguration('kbach.lint', uri ?? vscode.window.activeTextEditor?.document.uri);
  const levels = config.inspect<string>('nativeUnsupported') ?? { key: '' };
  const inWorkspace = !!vscode.workspace.workspaceFolders?.length;
  const next = toggleNativeLevel(inWorkspace ? levels : { globalValue: levels.globalValue });
  const target = !inWorkspace
    ? vscode.ConfigurationTarget.Global
    : next.level === 'workspaceFolder'
      ? vscode.ConfigurationTarget.WorkspaceFolder
      : vscode.ConfigurationTarget.Workspace;
  await config.update('nativeUnsupported', next.value, target);
  const state = next.on ? 'on' : 'off';
  const where = !inWorkspace ? 'everywhere' : next.level === 'workspaceFolder' ? 'in this folder' : 'in this workspace';
  log?.info(`Web-only warnings turned ${state} ${where}`);
  void vscode.window.showInformationMessage(
    `Kbach: web-only warnings are ${state} ${where}. "Kbach: Toggle Web-Only Warnings" turns them ${next.on ? 'off' : 'on'} again.`,
  );
}

/**
 * - "Replace with X" for a typo with a suggestion, and "Remove X" for a conflict.
 * - "Turn off web-only warnings" on a class React Native can't show (TOGGLE_NATIVE).
 * - At the cursor: "Group hover: classes" (`hover:a hover:b` -> `hover:(a b)`) and "Ungroup
 *   hover:", classActions.ts.
 */
class KbachCodeActionProvider implements vscode.CodeActionProvider {
  provideCodeActions(document: vscode.TextDocument, range: vscode.Range, context: vscode.CodeActionContext): vscode.CodeAction[] | Promise<vscode.CodeAction[]> {
    // on save, or from "Source Action…": only the fix-all, which asks for no range
    if (context.only?.contains(FIX_ALL)) return fixAllAction(document);
    if (context.only && !context.only.contains(vscode.CodeActionKind.QuickFix) && !context.only.contains(vscode.CodeActionKind.RefactorRewrite)) return [];
    if (!isKbachDocument(document)) return [];
    const actions: vscode.CodeAction[] = [];
    const here = classStringAt(document, document.offsetAt(range.start));
    if (here) {
      const offset = document.offsetAt(range.start) - here.start;
      const grouped = groupVariantAt(here.text, offset);
      if (grouped) {
        actions.push(editAction(document, here, `Group the ${grouped.count} "${grouped.variant}:" classes into ${grouped.variant}:(…)`, vscode.CodeActionKind.RefactorRewrite, grouped.edit));
      }
      const ungrouped = ungroupAt(here.text, offset);
      if (ungrouped) {
        actions.push(editAction(document, here, `Ungroup ${ungrouped.prefix}(…) into separate classes`, vscode.CodeActionKind.RefactorRewrite, ungrouped.edit));
      }
    }
    for (const diagnostic of context.diagnostics) {
      if (diagnostic.source === 'kbach' && diagnostic.code === CONFLICT_CODE) {
        const s = classStringAt(document, document.offsetAt(diagnostic.range.start));
        if (!s) continue;
        const start = document.offsetAt(diagnostic.range.start) - s.start;
        const end = document.offsetAt(diagnostic.range.end) - s.start;
        // named as the whole class: `md:px-8`, where `px-8` is written inside md:(…)
        const cls = splitTokensWithOffsets(s.text, 0).find((m) => m.start === start)?.token ?? s.text.slice(start, end);
        const action = editAction(document, s, `Remove "${cls}"`, vscode.CodeActionKind.QuickFix, removeClassAt(s.text, start, end));
        action.diagnostics = [diagnostic];
        actions.push(action);
        continue;
      }
      if (diagnostic.source === 'kbach' && diagnostic.code === NATIVE_CODE) {
        // one for all of them: it switches a setting, not this class
        if (actions.some((a) => a.command?.command === TOGGLE_NATIVE)) continue;
        const action = new vscode.CodeAction('Turn off web-only warnings in this workspace', vscode.CodeActionKind.QuickFix);
        action.command = { command: TOGGLE_NATIVE, title: action.title, arguments: [document.uri] };
        action.diagnostics = [diagnostic];
        actions.push(action);
        continue;
      }
      if (diagnostic.source !== 'kbach' || typeof diagnostic.code !== 'string') continue;
      const suggestion = diagnostic.code;
      const action = new vscode.CodeAction(`Replace with "${suggestion}"`, vscode.CodeActionKind.QuickFix);
      action.edit = new vscode.WorkspaceEdit();
      action.edit.replace(document.uri, diagnostic.range, suggestion);
      action.diagnostics = [diagnostic];
      action.isPreferred = true;
      actions.push(action);
    }
    return actions;
  }
}

// Per folder: finding the package.json reads the disk, and this runs on every check.
const reactNativeProjectCache = new Map<string, boolean>();

/** A path as the reader knows it: relative to its workspace folder. */
function shortPath(fsPath: string): string {
  return vscode.workspace.asRelativePath(fsPath, (vscode.workspace.workspaceFolders?.length ?? 0) > 1);
}

/** Each open document's status, for its version: a file's own import can switch it on. */
const statusCache = new Map<string, { version: number; status: FileStatus }>();
/** The last status logged per document, so the log says each change once. */
const loggedStatus = new Map<string, string>();

function computeStatus(document: vscode.TextDocument): FileStatus {
  const settings = vscode.workspace.getConfiguration('kbach', document.uri);
  if (!settings.get<boolean>('enable', true)) return { active: false, reason: 'Turned off by kbach.enable' };
  const exclude = settings.get<string[]>('exclude', []);
  if (exclude.some((pattern) => vscode.languages.match({ pattern }, document) > 0)) return { active: false, reason: 'Matched by kbach.exclude' };
  return detectFile(document.uri.scheme === 'file' ? document.uri.fsPath : null, document.languageId, document.getText(), {
    always: settings.get<string>('detect') === 'always',
    stopAt: (vscode.workspace.workspaceFolders ?? []).map((folder) => folder.uri.fsPath),
  });
}

/** Whether the extension works in this document, and why (detectFile.ts, plus the settings). */
function fileStatus(document: vscode.TextDocument): FileStatus {
  const key = document.uri.toString();
  const hit = statusCache.get(key);
  if (hit && hit.version === document.version) return hit.status;
  const status = computeStatus(document);
  statusCache.set(key, { version: document.version, status });

  const line = `${status.active ? 'on' : 'off'}: ${status.reason}${status.source ? ` (${shortPath(status.source)})` : ''}`;
  if (LANGUAGES.includes(document.languageId) && loggedStatus.get(key) !== line) {
    loggedStatus.set(key, line);
    log?.info(`${document.uri.scheme === 'file' ? shortPath(document.uri.fsPath) : document.uri.toString()}: ${line}`);
  }
  return status;
}

function isKbachDocument(document: vscode.TextDocument): boolean {
  return fileStatus(document).active;
}

let statusItem: vscode.StatusBarItem | undefined;

/**
 * "✓ Kbach" when the extension works in the open file, "⊘ Kbach" when it doesn't, "⚠ Kbach" when
 * the config didn't load. The tooltip says why; a click opens the log. Hidden for other languages.
 */
function updateStatusBar(): void {
  if (!statusItem) return;
  const document = vscode.window.activeTextEditor?.document;
  if (!document || !LANGUAGES.includes(document.languageId)) {
    statusItem.hide();
    return;
  }
  const status = fileStatus(document);
  const key = configKey(document);
  const problem = status.active && key ? configProblems.get(key) : undefined;
  const tooltip = new vscode.MarkdownString();
  tooltip.supportThemeIcons = true;
  if (!status.active) {
    statusItem.text = '$(circle-slash) Kbach';
    statusItem.backgroundColor = undefined;
    tooltip.appendMarkdown(`**Kbach is off in this file.** ${status.reason}.`);
  } else if (problem) {
    statusItem.text = '$(warning) Kbach';
    statusItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
    tooltip.appendMarkdown(`**The config didn't load,** so the default theme is used.\n\n`);
    tooltip.appendText(problem);
  } else {
    statusItem.text = '$(check) Kbach';
    statusItem.backgroundColor = undefined;
    const target = documentKind(document.languageId) === 'html' ? 'web page' : isReactNativeWorkspace(document) ? 'React Native' : 'web';
    tooltip.appendMarkdown(`**Kbach is on** (${target}). ${status.reason}.`);
  }
  if (status.source) tooltip.appendMarkdown(`\n\n\`${shortPath(status.source)}\``);
  tooltip.appendMarkdown('\n\nClick for the log.');
  statusItem.tooltip = tooltip;
  statusItem.show();
}

function isReactNativeWorkspace(document: vscode.TextDocument): boolean {
  if (document.uri.scheme !== 'file') return false;
  // The file's own folder: in a monorepo the workspace folder is the root, which isn't the app.
  const startDir = path.dirname(document.uri.fsPath);
  let cached = reactNativeProjectCache.get(startDir);
  if (cached === undefined) {
    cached = isReactNativeProject(startDir);
    reactNativeProjectCache.set(startDir, cached);
  }
  return cached;
}

type Rule = 'unknownClass' | 'conflict' | 'nativeUnsupported';

interface Problem {
  rule: Rule;
  range: vscode.Range;
  message: string;
  /** `diagnostic.code`: a typo's fix as written in place, or what kind of problem it is. */
  code?: string;
}

/** Every problem in the document, whatever the settings say about showing them. Null if it changed meanwhile. */
async function findProblems(document: vscode.TextDocument): Promise<Problem[] | null> {
  const versionAtStart = document.version;
  const problems: Problem[] = [];
  // (an HTML page is always web, whatever project it sits in)
  const checkNativeSupport = documentKind(document.languageId) === 'js' && isReactNativeWorkspace(document);
  const themeJson = await resolveEffectiveThemeJson(document);
  const ownClasses = ownCssClasses(document);

  for (const classString of scanClassStrings(document.getText(), documentKind(document.languageId))) {
    const matches = splitTokensWithOffsets(classString.text, classString.start);
    const known: typeof matches = [];
    for (const match of matches) {
      const range = new vscode.Range(document.positionAt(match.start), document.positionAt(match.end));

      if (!isKnownToken(match.token, themeJson)) {
        // a class the project's own CSS defines (`.card` in styles.css) isn't a mistake
        if (ownClasses.has(match.token)) continue;
        // The engine's suggestion first (it knows Tailwind shades and the
        // project's own theme); the scraped word list is the fallback.
        const suggestion = suggestFromEngine(match.token, themeJson) ?? suggestCorrection(match.token, [...Object.keys(composeOf(themeJson)), ...ownClasses]);
        const tailwindShade = /-(?:50|[1-9]00|950)(?:\/|$)/.test(match.token);
        const message = suggestion
          ? `Unknown Kbach class "${match.token}". Did you mean "${suggestion}"?` + (tailwindShade ? ' Kbach color shades run 1–12, not 50–950.' : '')
          : `Unknown Kbach class "${match.token}"`;
        // The fix, as written in place, for the code action. Inside a variant group it drops the
        // group's variants.
        problems.push({ rule: 'unknownClass', range, message, code: suggestion ? writtenForm(suggestion, match) : undefined });
        continue;
      }

      // Classes that work on the web but do nothing on React Native, with no warning there
      // (`group-*`, `peer-*`, `has-[…]`, grid, `before:`). Only in a React Native project.
      if (checkNativeSupport) {
        const reason = nativeUnsupportedReason(match.token);
        if (reason) problems.push({ rule: 'nativeUnsupported', range, message: `"${match.token}" does nothing on React Native: ${reason}`, code: NATIVE_CODE });
      }
      known.push(match);
    }

    // Two classes in this string that set the same CSS, or one written twice (conflicts.ts). In a
    // React Native project a web-only class next to its phone fallback is no conflict.
    const classes = known.map((m) => m.token);
    const webOnly = checkNativeSupport ? (cls: string) => nativeUnsupportedReason(cls) !== null : undefined;
    for (const conflict of findConflicts(classes, (cls) => resolveToken(cls, themeJson).rules, webOnly)) {
      const m = known[conflict.index]!;
      const range = new vscode.Range(document.positionAt(m.start), document.positionAt(m.end));
      problems.push({ rule: 'conflict', range, message: conflictMessage(classes, conflict), code: CONFLICT_CODE });
    }
  }
  // The document may have closed, or changed, while the theme loaded: these results are old.
  if (document.isClosed || document.version !== versionAtStart) return null;
  return problems;
}

const SEVERITY: Record<string, vscode.DiagnosticSeverity> = {
  error: vscode.DiagnosticSeverity.Error,
  warning: vscode.DiagnosticSeverity.Warning,
  info: vscode.DiagnosticSeverity.Information,
  hint: vscode.DiagnosticSeverity.Hint,
};

async function runDiagnostics(document: vscode.TextDocument, collection: vscode.DiagnosticCollection): Promise<void> {
  if (!LANGUAGES.includes(document.languageId)) return;
  if (!isKbachDocument(document)) {
    collection.delete(document.uri); // (a page that stopped loading Kbach keeps no old warnings)
    return;
  }
  const problems = await findProblems(document);
  if (!problems) return;
  const lint = vscode.workspace.getConfiguration('kbach.lint', document.uri);
  const diagnostics: vscode.Diagnostic[] = [];
  for (const problem of problems) {
    const severity = SEVERITY[lint.get<string>(problem.rule, 'warning')];
    if (severity === undefined) continue; // "ignore"
    const diagnostic = new vscode.Diagnostic(problem.range, problem.message, severity);
    diagnostic.source = 'kbach';
    if (problem.code) diagnostic.code = problem.code;
    diagnostics.push(diagnostic);
  }
  collection.set(document.uri, diagnostics);
}

/**
 * `source.fixAll.kbach`: every unknown class with a sure fix, replaced. Run on save with
 * `"editor.codeActionsOnSave": { "source.fixAll.kbach": "explicit" }`. Conflicts are left alone:
 * which of the two to keep is the user's choice.
 */
async function fixAllAction(document: vscode.TextDocument): Promise<vscode.CodeAction[]> {
  if (!isKbachDocument(document)) return [];
  const problems = await findProblems(document);
  const fixes = (problems ?? []).filter((p) => p.rule === 'unknownClass' && p.code);
  if (!fixes.length) return [];
  const action = new vscode.CodeAction(`Fix ${fixes.length} unknown Kbach class${fixes.length === 1 ? '' : 'es'}`, FIX_ALL);
  action.edit = new vscode.WorkspaceEdit();
  for (const fix of fixes) action.edit.replace(document.uri, fix.range, fix.code!);
  return [action];
}

/**
 * The classes the project's own stylesheets define (userCss.ts), kept current by a watcher. They
 * aren't flagged as unknown.
 */
const stylesheetClasses = new Map<string, Set<string>>();
/** Their union per project root, built on demand; cleared whenever a stylesheet changes. */
const rootCssClassCache = new Map<string, Set<string>>();

function readStylesheet(fsPath: string): void {
  rootCssClassCache.clear();
  try {
    stylesheetClasses.set(fsPath, classesInCss(readFileSync(fsPath, 'utf-8')));
  } catch {
    stylesheetClasses.delete(fsPath);
  }
}

/** Build output and dependencies aren't the project's own CSS. */
const NOT_OWN_CSS = `**/{${SKIPPED_DIRS.join(',')}}/**`;

function isOwnStylesheet(fsPath: string): boolean {
  return isUserStylesheet(fsPath) && !isInSkippedDir(fsPath);
}

/**
 * The classes the document's own CSS defines: every stylesheet under its project root, and for an
 * HTML page its `<style>` blocks and the local stylesheets it links.
 */
function ownCssClasses(document: vscode.TextDocument): Set<string> {
  if (document.uri.scheme !== 'file') return new Set();
  const dir = path.dirname(document.uri.fsPath);
  const root = findProjectRoot(dir) ?? vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath ?? dir;
  let classes = rootCssClassCache.get(root);
  if (!classes) {
    classes = new Set();
    for (const [file, set] of stylesheetClasses) {
      const rel = path.relative(root, file);
      if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) for (const c of set) classes.add(c);
    }
    rootCssClassCache.set(root, classes);
  }
  if (documentKind(document.languageId) !== 'html') return classes;
  const page = pageCssClasses(document.getText(), document.uri.fsPath);
  for (const c of classes) page.add(c);
  return page;
}

/** Which files are Kbach's can change: a package.json or a config was added, edited or removed. */
function clearDetection(): void {
  clearDetectionCache();
  statusCache.clear();
}

/**
 * A file that feeds a theme changed, by a save or on disk (`git pull`, another tool). Clears the
 * theme of each root it affects:
 * - a `kbach.config.*`: its folder;
 * - a `package.json`: its folder (which default theme applies), and the React Native cache;
 * - a file a CommonJS config `require()`d: that config's root. Returns whether anything was
 *   cleared.
 */
function handleFileChanged(uri: vscode.Uri): boolean {
  if (uri.scheme !== 'file') return false;
  const fsPath = uri.fsPath;
  if (fsPath.split(/[\\/]/).includes('node_modules')) return false;
  const base = path.basename(fsPath);
  const roots = new Set(rootsDependingOn(fsPath));
  if (CONFIG_FILES.includes(base)) {
    roots.add(path.dirname(fsPath));
    clearDetection();
    log?.info(`${shortPath(fsPath)} changed: reloading it`);
  }
  if (base === 'package.json') {
    clearDetection();
    roots.add(path.dirname(fsPath));
    reactNativeProjectCache.clear();
  }
  if (roots.size === 0) return false;
  for (const root of roots) {
    invalidateThemeJsonForRoot(root);
    configProblems.delete(root);
  }
  // Both keyed by theme-JSON content, so never WRONG after a change —
  // cleared only so superseded themes' entries don't pile up.
  staticCompletionItemsCache.clear();
  parsedColorsCache.clear();
  return true;
}

export function activate(context: vscode.ExtensionContext): void {
  log = vscode.window.createOutputChannel('Kbach', { log: true });
  log.info(`Kbach IntelliSense ${String(context.extension.packageJSON.version)} started`);
  statusItem = vscode.window.createStatusBarItem('kbach.status', vscode.StatusBarAlignment.Right, 100);
  statusItem.name = 'Kbach';
  statusItem.command = 'kbach.showOutput';
  context.subscriptions.push(log, statusItem);

  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(LANGUAGES, new KbachCompletionProvider()),
    vscode.languages.registerHoverProvider(LANGUAGES, new KbachHoverProvider()),
    vscode.languages.registerColorProvider(LANGUAGES, new KbachColorProvider()),
    vscode.languages.registerCodeActionsProvider(LANGUAGES, new KbachCodeActionProvider(), {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix, vscode.CodeActionKind.RefactorRewrite, FIX_ALL],
    }),
  );

  const diagnosticCollection = vscode.languages.createDiagnosticCollection('kbach');
  context.subscriptions.push(diagnosticCollection);

  // One timer per document, so checking several at once doesn't cancel all but the last.
  const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const scheduleDiagnostics = (document: vscode.TextDocument) => {
    const key = document.uri.toString();
    const existing = debounceTimers.get(key);
    if (existing) clearTimeout(existing);
    debounceTimers.set(
      key,
      setTimeout(() => {
        debounceTimers.delete(key);
        void runDiagnostics(document, diagnosticCollection).then(() => {
          if (document === vscode.window.activeTextEditor?.document) updateStatusBar();
        });
      }, 300),
    );
  };
  const rediagnoseAll = () => {
    for (const doc of vscode.workspace.textDocuments) scheduleDiagnostics(doc);
  };
  const onThemeInputChanged = (uri: vscode.Uri) => {
    if (!handleFileChanged(uri)) return;
    rediagnoseAll();
    updateStatusBar();
  };

  rediagnoseAll();
  updateStatusBar();

  // The project's own stylesheets: read once (then the checks run again with them), kept current below.
  const readAllStylesheets = () =>
    vscode.workspace.findFiles('**/*.{css,scss,less}', NOT_OWN_CSS, 5000).then((uris) => {
      stylesheetClasses.clear();
      rootCssClassCache.clear();
      for (const uri of uris) if (isOwnStylesheet(uri.fsPath)) readStylesheet(uri.fsPath);
      rediagnoseAll();
    });
  void readAllStylesheets();

  context.subscriptions.push(
    vscode.commands.registerCommand('kbach.showOutput', () => log?.show()),
    vscode.commands.registerCommand(TOGGLE_NATIVE, (uri?: vscode.Uri) => toggleNativeWarnings(uri)),
    // Everything read from disk, read again: for a change the watchers can't see.
    vscode.commands.registerCommand('kbach.restart', async () => {
      clearDetection();
      loggedStatus.clear();
      reactNativeProjectCache.clear();
      invalidateAllThemes();
      configProblems.clear();
      staticCompletionItemsCache.clear();
      parsedColorsCache.clear();
      await readAllStylesheets();
      updateStatusBar();
      log?.info('Restarted: configs, projects and stylesheets read again');
      vscode.window.setStatusBarMessage('Kbach restarted', 3000);
    }),
    vscode.window.onDidChangeActiveTextEditor(() => updateStatusBar()),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('kbach')) return;
      statusCache.clear();
      rediagnoseAll();
      updateStatusBar();
    }),
  );
  const onStylesheetChanged = (uri: vscode.Uri, deleted = false) => {
    if (uri.scheme !== 'file' || !isOwnStylesheet(uri.fsPath)) return;
    if (deleted) {
      stylesheetClasses.delete(uri.fsPath);
      rootCssClassCache.clear();
    } else {
      readStylesheet(uri.fsPath);
    }
    rediagnoseAll();
  };
  const cssWatcher = vscode.workspace.createFileSystemWatcher('**/*.{css,scss,less}');
  context.subscriptions.push(
    cssWatcher,
    cssWatcher.onDidCreate((uri) => onStylesheetChanged(uri)),
    cssWatcher.onDidChange((uri) => onStylesheetChanged(uri)),
    cssWatcher.onDidDelete((uri) => onStylesheetChanged(uri, true)),
  );

  // Every JS and JSON file: a config can `require()` helpers. handleFileChanged keeps the ones that
  // matter.
  const watcher = vscode.workspace.createFileSystemWatcher('**/*.{js,cjs,mjs,json}');
  context.subscriptions.push(
    watcher,
    watcher.onDidCreate(onThemeInputChanged),
    watcher.onDidChange(onThemeInputChanged),
    watcher.onDidDelete(onThemeInputChanged),
    vscode.workspace.onDidOpenTextDocument(scheduleDiagnostics),
    vscode.workspace.onDidChangeTextDocument((e) => scheduleDiagnostics(e.document)),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      const key = doc.uri.toString();
      const pending = debounceTimers.get(key);
      if (pending) clearTimeout(pending);
      debounceTimers.delete(key);
      diagnosticCollection.delete(doc.uri);
      statusCache.delete(key);
      loggedStatus.delete(key);
    }),
    // Saves too: a file outside every workspace folder gets no watcher events. Both firing is fine.
    vscode.workspace.onDidSaveTextDocument((doc) => onThemeInputChanged(doc.uri)),
  );
}

export function deactivate(): void {}
