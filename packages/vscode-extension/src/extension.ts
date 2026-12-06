import * as vscode from 'vscode';
import * as path from 'node:path';
import { MODIFIERS, BASE_UTILITIES, COLOR_PREFIXES } from '@kbach/react/tools';
import { isKnownToken, describeToken, suggestFromEngine, resolveThemeJsonForDir, resolveHtmlThemeJson, invalidateThemeJsonForRoot, resolveToken, DEFAULT_THEME_JSON, WEB_DEFAULT_THEME_JSON } from './engine';
import { rootsDependingOn } from './kbachConfigLoader';
import { scanClassTokens, scanClassStrings, splitTokensWithOffsets, splitRespectingBrackets, writtenForm, documentKind, type ClassString } from './scanTokens';
import { findConflicts, conflictMessage } from './conflicts';
import { groupVariantAt, ungroupAt, removeClassAt, type TextEdit } from './classActions';
import { isInsideClassNameContext, isInsideHtmlClassContext } from './completionContext';
import { suggestCorrection } from './suggestCorrection';
import { parseColorFromText } from './colorValue';
import { buildColorReplacement, isArbitraryColorToken } from './colorToken';
import { isReactNativeProject, nativeUnsupportedReason } from './nativeUnsupported';
import { findProjectRoot } from './projectRoot';
import { pageLoadsKbach, projectHasKbach } from './htmlConfig';
import { classesInCss, isUserStylesheet, pageCssClasses } from './userCss';
import { readFileSync } from 'node:fs';
import type { ColorEntry } from './defaultTheme';

// `html`: a plain HTML page on @kbach/browser (2026-12-06; before, an .html file got nothing at all)
const LANGUAGES = ['javascript', 'javascriptreact', 'typescript', 'typescriptreact', 'html'];

// VS Code's default word pattern stops at `-`/`[`/`:`/`/`/`%`/`#` — none of
// which are optional for a real Kbach token (`bg-blue-6`, `dark:`,
// `w-[calc(100%-1rem)]`). Used for both hover's word-at-position lookup
// and the diagnostic range VS Code quick-fixes anchor to.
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

/**
 * `kbach.config.js`-aware caches are keyed by the resolved THEME JSON
 * string itself, not by project root — every workspace with the same
 * (or no) customization shares one cache entry, and the overwhelmingly
 * common "no kbach.config.js at all" case costs exactly what it always
 * did (one cache entry, built once). `resolveEffectiveThemeJson` below is
 * what turns a document into the right cache key.
 */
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

// Warned-about roots — so a broken kbach.config.js gets exactly ONE
// warning per session, not one on every debounced diagnostics pass,
// hover, and completion request until it's fixed. Cleared whenever that
// root's theme is invalidated (`handleFileChanged` below), so a renewed
// failure after an attempted fix warns again.
const warnedConfigRoots = new Set<string>();

/**
 * The theme a given document should actually be resolved against —
 * `DEFAULT_THEME_JSON` for a non-file document (untitled, etc.) or a
 * project with no `kbach.config.js`; that project's own merged theme
 * otherwise. A load/evaluate failure (a real syntax error in the config
 * file, most likely) is caught HERE rather than in engine.ts, which has
 * no access to `vscode.window` to actually surface it — shown once per
 * root via a warning notification. engine.ts itself caches the default
 * theme as that root's fallback after a failure, so a broken config isn't
 * re-attempted on every keystroke until it (or a file it loads) changes.
 */
async function resolveEffectiveThemeJson(document: vscode.TextDocument): Promise<string> {
  const html = documentKind(document.languageId) === 'html';
  if (document.uri.scheme !== 'file') return html ? WEB_DEFAULT_THEME_JSON : DEFAULT_THEME_JSON;
  const startDir = path.dirname(document.uri.fsPath);
  try {
    if (html) {
      const json = await resolveHtmlThemeJson(document.getText(), document.uri.fsPath);
      warnedConfigRoots.delete('html:' + document.uri.fsPath); // working again: a later failure warns again
      return json;
    }
    return await resolveThemeJsonForDir(startDir);
  } catch (err) {
    if (html) {
      // the page's own window.kbachConfig failed to run: once per page until it works again
      const key = 'html:' + document.uri.fsPath;
      if (!warnedConfigRoots.has(key)) {
        warnedConfigRoots.add(key);
        const message = err instanceof Error ? err.message : String(err);
        void vscode.window.showWarningMessage(`Kbach: couldn't read this page's window.kbachConfig — using the default theme instead. (${message})`);
      }
      return WEB_DEFAULT_THEME_JSON;
    }
    const root = findProjectRoot(startDir);
    if (root && !warnedConfigRoots.has(root)) {
      warnedConfigRoots.add(root);
      const message = err instanceof Error ? err.message : String(err);
      void vscode.window.showWarningMessage(`Kbach: couldn't load kbach.config.js — using the default theme instead. (${message})`);
    }
    return DEFAULT_THEME_JSON;
  }
}

// Built lazily per resolved theme, not per-keystroke. `describeToken`
// calls the real WASM engine; doing that 2500+ times on every single
// completion request (every keystroke inside a className string) would
// be real, needless per-request cost for a list whose contents only ever
// change when the EFFECTIVE theme does (practically never mid-session,
// outside an explicit kbach.config.js save).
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
      // Every color this document's EFFECTIVE theme actually has — the
      // real palette plus whatever a project's own kbach.config.js
      // `extend.colors`/`theme.colors` added or replaced, not just the
      // built-in default families. One flat list (not grouped by a
      // "family-N" shade guess, which a custom color's own name — e.g.
      // `surface-dim` — wouldn't fit and would otherwise get silently
      // dropped) — VS Code's own fuzzy filtering handles narrowing it
      // down as the user keeps typing.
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
      markdown.appendCodeblock(resolveToken(token, themeJson).rules.map((r) => r.rule).join('\n'), 'css');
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
 * VS Code's NATIVE color decorator + picker wheel (`DocumentColorProvider`)
 * — distinct from the hover provider's own static swatch image. A Kbach
 * class names a PALETTE ENTRY, not a literal color value the way CSS's
 * own `color: #fff` is, so there's no single "the" literal to overwrite
 * in place when a new color is picked — `provideColorPresentations`
 * instead rewrites the whole token to the equivalent arbitrary-value
 * class for whatever was picked (`bg-blue-6` -> `bg-[#ff0000]`), via
 * `buildColorReplacement` (colorToken.ts), preserving every modifier
 * prefix and the original color-utility name unchanged.
 *
 * ONLY offered for arbitrary-value tokens (`bg-[#fff]`), though — a
 * NAMED palette shade (`bg-blue-6`) deliberately does NOT get this
 * editable decorator at all (`isArbitraryColorToken` filters it out
 * below), by explicit design: this widget's only possible edit for a
 * named shade is to blow it away into a raw literal hex, which defeats
 * the entire point of a curated, theme-linked palette — a drag on the
 * wheel is exactly the kind of accidental edit that should NOT be one
 * click away for those. The named shade's color is still visible via the
 * hover provider's own static (non-editable) swatch image, just not
 * picker-editable through this one.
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

    // NOT `context.document.getText(context.range)` — this runs on every
    // tick while the user drags the wheel, and VS Code keeps re-using the
    // SAME `range` object from the picker's original `ColorInformation`
    // for every call in that session. The replacement token's length can
    // differ from the original's (`bg-[#fff]` -> `bg-[#ff0000]`, or any
    // alpha < 1 switching to an `rgba(...)` form — see
    // `buildColorReplacement`), so the moment such an edit lands, that
    // original range no longer covers the token — every later tick in the
    // same drag would read a stale, wrong substring, fail to parse as a
    // color-utility token, and silently return `[]`: the picker "does
    // nothing" past the very first tick (confirmed live). Re-scanning the
    // CURRENT document for the token that starts at the same offset the
    // picker originally opened on finds the token's real, current
    // boundaries every tick. The explicit `textEdit` below (rather than
    // the default label-over-`context.range` insertion) is what actually
    // targets THIS freshly-computed range instead of the stale one.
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

/**
 * - One-click "Replace with X" for a diagnostic that carried a typo suggestion (`diagnostic.code`,
 *   set in `runDiagnostics`), and "Remove X" for a conflict.
 * - At the cursor (2026-11-29): "Group hover: classes" (`hover:a hover:b` -> `hover:(a b)`) and
 *   "Ungroup hover:" (the reverse, one level), classActions.ts.
 */
class KbachCodeActionProvider implements vscode.CodeActionProvider {
  provideCodeActions(document: vscode.TextDocument, range: vscode.Range, context: vscode.CodeActionContext): vscode.CodeAction[] {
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
      // 'native-unsupported' is a sentinel `code` runDiagnostics also
      // sets (on a DIFFERENT diagnostic kind — see its own comment) —
      // never an actual typo suggestion to offer as a replacement.
      if (diagnostic.source !== 'kbach' || typeof diagnostic.code !== 'string' || diagnostic.code === 'native-unsupported') continue;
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

// Cached per starting directory — isReactNativeProject() does real disk
// I/O (walks up looking for the nearest package.json), and this runs on
// every debounced diagnostics pass, not just once.
const reactNativeProjectCache = new Map<string, boolean>();

// Per directory, like the cache above: whether an HTML page there sits in a project with Kbach.
const kbachProjectCache = new Map<string, boolean>();

/**
 * Whether the extension has anything to do in this document. Always for JS/TS (as before); for an
 * HTML page, only one styled by Kbach (htmlConfig.ts's `pageLoadsKbach`, or a project with a
 * kbach.config.* or an @kbach/* dependency): the extension starts for every .html file, and on a
 * page using other CSS every class would be flagged as unknown.
 */
function isKbachDocument(document: vscode.TextDocument): boolean {
  if (documentKind(document.languageId) === 'js') return true;
  if (pageLoadsKbach(document.getText())) return true;
  if (document.uri.scheme !== 'file') return false;
  const dir = path.dirname(document.uri.fsPath);
  let cached = kbachProjectCache.get(dir);
  if (cached === undefined) {
    const root = findProjectRoot(dir);
    cached = projectHasKbach(dir) || (!!root && projectHasKbach(root));
    kbachProjectCache.set(dir, cached);
  }
  return cached;
}

function isReactNativeWorkspace(document: vscode.TextDocument): boolean {
  if (document.uri.scheme !== 'file') return false;
  // The FILE's own directory, not the VS Code workspace folder root — in
  // a monorepo (this very repo included) the workspace folder is usually
  // the repo root, which has no react-native/expo dependency itself;
  // isReactNativeProject() walks up from here to find the nearest
  // package.json (e.g. packages/react-native/'s own), same reasoning as
  // its own doc comment.
  const startDir = path.dirname(document.uri.fsPath);
  let cached = reactNativeProjectCache.get(startDir);
  if (cached === undefined) {
    cached = isReactNativeProject(startDir);
    reactNativeProjectCache.set(startDir, cached);
  }
  return cached;
}

async function runDiagnostics(document: vscode.TextDocument, collection: vscode.DiagnosticCollection): Promise<void> {
  if (!LANGUAGES.includes(document.languageId)) return;
  if (!isKbachDocument(document)) {
    collection.delete(document.uri); // (a page that stopped loading Kbach keeps no old warnings)
    return;
  }
  const versionAtStart = document.version;
  const diagnostics: vscode.Diagnostic[] = [];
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
          ? `Unknown Kbach class "${match.token}" — did you mean "${suggestion}"?` +
            (tailwindShade ? ' Kbach color shades run 1–12, not 50–950.' : '')
          : `Unknown Kbach class "${match.token}"`;
        const diagnostic = new vscode.Diagnostic(range, message, vscode.DiagnosticSeverity.Warning);
        diagnostic.source = 'kbach';
        // Carries the suggestion for KbachCodeActionProvider to read
        // directly — never re-parsed out of `message`'s own text, which is
        // a display string, not an API contract. As it's written in place: a
        // class inside a variant group gets its fix without the group's variants.
        if (suggestion) diagnostic.code = writtenForm(suggestion, match);
        diagnostics.push(diagnostic);
        continue;
      }

      // A SEPARATE, real-engine-resolves-fine-on-web case: `group-hover:`/
      // `peer-*`/`has-[…]`/grid/pseudo-elements parse without error and
      // apply ZERO style on native, with no runtime warning at all —
      // confirmed the single most dangerous silent-failure class this
      // project's own docs describe (root AGENTS.md's "read this first"
      // callout). Only ever checked in a React Native workspace — these
      // all work completely normally on web.
      if (checkNativeSupport) {
        const reason = nativeUnsupportedReason(match.token);
        if (reason) {
          const diagnostic = new vscode.Diagnostic(
            range,
            `"${match.token}" parses but applies NO style on React Native — ${reason}`,
            vscode.DiagnosticSeverity.Warning,
          );
          diagnostic.source = 'kbach';
          diagnostic.code = 'native-unsupported';
          diagnostics.push(diagnostic);
        }
      }
      known.push(match);
    }

    // Two classes in this string that set the same CSS (`p-4 … p-6`), or one written twice:
    // only one of them does anything (conflicts.ts). Per string: across clsx() arguments an
    // override is usually on purpose.
    const classes = known.map((m) => m.token);
    for (const conflict of findConflicts(classes, (cls) => resolveToken(cls, themeJson).rules)) {
      const m = known[conflict.index]!;
      const range = new vscode.Range(document.positionAt(m.start), document.positionAt(m.end));
      const diagnostic = new vscode.Diagnostic(range, conflictMessage(classes, conflict), vscode.DiagnosticSeverity.Warning);
      diagnostic.source = 'kbach';
      diagnostic.code = CONFLICT_CODE;
      diagnostics.push(diagnostic);
    }
  }
  // The theme await above can outlive the document: a tab closed while a
  // config import was still pending had its diagnostics deleted by
  // onDidCloseTextDocument FIRST, and setting them here would resurrect
  // stale warnings for a closed file that nothing ever clears. A newer
  // edit (version bump) already has its own run scheduled.
  if (document.isClosed || document.version !== versionAtStart) return;
  collection.set(document.uri, diagnostics);
}

/**
 * The project's own stylesheets' classes (userCss.ts), by file: found when the extension starts
 * and kept current by a watcher. A class one of them defines isn't flagged as unknown.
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
const NOT_OWN_CSS = '**/{node_modules,dist,build,out,.next,.nuxt,.svelte-kit,.git,coverage}/**';

function isOwnStylesheet(fsPath: string): boolean {
  return isUserStylesheet(fsPath) && !/[\\/](?:node_modules|dist|build|out|\.next|\.nuxt|\.svelte-kit|\.git|coverage)[\\/]/.test(fsPath);
}

/**
 * The classes the document's own CSS defines: every stylesheet under its project root (the nearest
 * package.json's folder, else its workspace folder, else its own folder), and for an HTML page its
 * `<style>` blocks and the local stylesheets its `<link>`s load (outside the workspace too).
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

const KBACH_CONFIG_BASENAMES = new Set(['kbach.config.js', 'kbach.config.cjs', 'kbach.config.mjs']);

/**
 * One handler for every way a file that feeds a theme can change — a save
 * inside VS Code AND a file-system event (`git checkout`/`pull`, another
 * tool's edit, a delete, a newly created config), which the save hook
 * alone never saw. Invalidates the theme of every root affected:
 * - a `kbach.config.*` itself (created, edited, or deleted) -> its dir;
 * - a `package.json` -> its dir (which binding's default theme applies,
 *   engine.ts's `baseThemeForRoot`), plus the whole React-Native-project
 *   cache (adding/removing `react-native`/`expo`, or a new package.json
 *   moving which root a file walks up to);
 * - any file a root's last-loaded CommonJS config `require()`d
 *   (`rootsDependingOn`, kbachConfigLoader.ts) -> that root.
 * Returns whether anything was invalidated.
 */
function handleFileChanged(uri: vscode.Uri): boolean {
  if (uri.scheme !== 'file') return false;
  const fsPath = uri.fsPath;
  if (fsPath.split(/[\\/]/).includes('node_modules')) return false;
  const base = path.basename(fsPath);
  const roots = new Set(rootsDependingOn(fsPath));
  if (KBACH_CONFIG_BASENAMES.has(base)) {
    roots.add(path.dirname(fsPath));
    kbachProjectCache.clear();
  }
  if (base === 'package.json') {
    kbachProjectCache.clear();
    roots.add(path.dirname(fsPath));
    reactNativeProjectCache.clear();
  }
  if (roots.size === 0) return false;
  for (const root of roots) {
    invalidateThemeJsonForRoot(root);
    warnedConfigRoots.delete(root);
  }
  // Both keyed by theme-JSON content, so never WRONG after a change —
  // cleared only so superseded themes' entries don't pile up.
  staticCompletionItemsCache.clear();
  parsedColorsCache.clear();
  return true;
}

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(LANGUAGES, new KbachCompletionProvider()),
    vscode.languages.registerHoverProvider(LANGUAGES, new KbachHoverProvider()),
    vscode.languages.registerColorProvider(LANGUAGES, new KbachColorProvider()),
    vscode.languages.registerCodeActionsProvider(LANGUAGES, new KbachCodeActionProvider(), {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix, vscode.CodeActionKind.RefactorRewrite],
    }),
  );

  const diagnosticCollection = vscode.languages.createDiagnosticCollection('kbach');
  context.subscriptions.push(diagnosticCollection);

  // One debounce timer PER DOCUMENT — a single shared timer meant every
  // call cancelled the previous document's pending run, so "re-diagnose
  // every open document" (activation, a config change, several tabs
  // restored at once) actually re-diagnosed only the LAST one.
  const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const scheduleDiagnostics = (document: vscode.TextDocument) => {
    const key = document.uri.toString();
    const existing = debounceTimers.get(key);
    if (existing) clearTimeout(existing);
    debounceTimers.set(
      key,
      setTimeout(() => {
        debounceTimers.delete(key);
        void runDiagnostics(document, diagnosticCollection);
      }, 300),
    );
  };
  const rediagnoseAll = () => {
    for (const doc of vscode.workspace.textDocuments) scheduleDiagnostics(doc);
  };
  const onThemeInputChanged = (uri: vscode.Uri) => {
    if (handleFileChanged(uri)) rediagnoseAll();
  };

  rediagnoseAll();

  // The project's own stylesheets: read once (then the checks run again with them), kept current below.
  void vscode.workspace.findFiles('**/*.{css,scss,less}', NOT_OWN_CSS, 5000).then((uris) => {
    for (const uri of uris) if (isOwnStylesheet(uri.fsPath)) readStylesheet(uri.fsPath);
    rediagnoseAll();
  });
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

  // Every JS-ish/JSON file, not just kbach.config.*: a config's own
  // require()d helper (`./tokens.js`) is just as much an input to its
  // theme. handleFileChanged filters to the few that actually matter.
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
    }),
    // Kept alongside the watcher: a file OUTSIDE every workspace folder
    // (opened on its own) gets no watcher events at all, but still saves.
    // A save inside a folder fires both — harmless, invalidation is
    // idempotent and each document's diagnostics debounce collapses the
    // duplicate schedule into one run.
    vscode.workspace.onDidSaveTextDocument((doc) => onThemeInputChanged(doc.uri)),
  );
}

export function deactivate(): void {}
