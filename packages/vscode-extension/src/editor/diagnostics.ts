import * as vscode from 'vscode';
import { conflictMessage, findConflicts } from '../conflicts';
import { LANGUAGES } from '../detectFile';
import { isKnownToken, resolveToken, suggestFromEngine } from '../engine';
import { nativeUnsupportedReason } from '../nativeUnsupported';
import { splitTokensWithOffsets, writtenForm } from '../scanTokens';
import { suggestCorrection } from '../suggestCorrection';
import { classStringsIn, isHtml, rangeOf } from './documents';
import { isInReactNativeProject, isKbachDocument } from './fileStatus';
import { ownCssClasses } from './stylesheets';
import { composeOf, themeOf } from './theme';

/** `diagnostic.code` of a conflict and of a web-only class. An unknown class has its fix there. */
export const CONFLICT = 'kbach-conflict';
export const WEB_ONLY = 'native-unsupported';

const TAILWIND_SHADE = /-(?:50|[1-9]00|950)(?:\/|$)/;

export interface Problem {
  /** Its setting, under `kbach.lint`. */
  rule: 'unknownClass' | 'conflict' | 'nativeUnsupported';
  range: vscode.Range;
  message: string;
  code?: string;
}

type ClassMatch = ReturnType<typeof splitTokensWithOffsets>[number];

/** What every check of one document needs. */
interface Checks {
  document: vscode.TextDocument;
  themeJson: string;
  ownClasses: Set<string>;
  isReactNative: boolean;
}

/** Every problem in the document, whatever the settings say about showing them. Null if it changed meanwhile. */
export async function findProblems(document: vscode.TextDocument): Promise<Problem[] | null> {
  const versionAtStart = document.version;
  const themeJson = await themeOf(document);
  const checks: Checks = {
    document,
    themeJson,
    ownClasses: ownCssClasses(document),
    // an HTML page is always web, whatever project it sits in
    isReactNative: !isHtml(document) && isInReactNativeProject(document),
  };

  const problems: Problem[] = [];
  for (const { text, start } of classStringsIn(document)) {
    const known: ClassMatch[] = [];
    for (const match of splitTokensWithOffsets(text, start)) {
      if (isKnownToken(match.token, themeJson)) {
        known.push(match);
        if (checks.isReactNative) problems.push(...webOnlyProblem(match, checks));
      } else if (!checks.ownClasses.has(match.token)) {
        problems.push(unknownClassProblem(match, checks));
      }
    }
    problems.push(...conflictProblems(known, checks));
  }

  const isOutdated = document.isClosed || document.version !== versionAtStart;
  return isOutdated ? null : problems;
}

function unknownClassProblem(match: ClassMatch, { document, themeJson, ownClasses }: Checks): Problem {
  const range = rangeOf(document, match.start, match.end);
  const unknown = `Unknown Kbach class "${match.token}"`;

  // The engine first: it knows Tailwind's shades and the project's theme. Then the word list.
  const suggestion =
    suggestFromEngine(match.token, themeJson) ??
    suggestCorrection(match.token, [...Object.keys(composeOf(themeJson)), ...ownClasses]);
  if (!suggestion) return { rule: 'unknownClass', range, message: unknown };

  const shadeHint = TAILWIND_SHADE.test(match.token) ? ' Kbach color shades run 1–12, not 50–950.' : '';
  return {
    rule: 'unknownClass',
    range,
    message: `${unknown}. Did you mean "${suggestion}"?${shadeHint}`,
    // as written in place: inside a variant group, without the group's variants
    code: writtenForm(suggestion, match),
  };
}

/** A class that works on the web and does nothing on a phone, with no warning there: `grid`, `group-hover:`, `before:`. */
function webOnlyProblem(match: ClassMatch, { document }: Checks): Problem[] {
  const reason = nativeUnsupportedReason(match.token);
  if (!reason) return [];
  return [
    {
      rule: 'nativeUnsupported',
      range: rangeOf(document, match.start, match.end),
      message: `"${match.token}" does nothing on React Native: ${reason}`,
      code: WEB_ONLY,
    },
  ];
}

/** Two classes that set the same CSS. On React Native a web-only class beside its phone fallback is fine. */
function conflictProblems(matches: ClassMatch[], { document, themeJson, isReactNative }: Checks): Problem[] {
  const classes = matches.map(({ token }) => token);
  const isWebOnly = (name: string) => nativeUnsupportedReason(name) !== null;
  const conflicts = findConflicts(classes, (name) => resolveToken(name, themeJson).rules, isReactNative ? isWebOnly : undefined);

  return conflicts.map((conflict) => {
    const { start, end } = matches[conflict.index]!;
    return { rule: 'conflict', range: rangeOf(document, start, end), message: conflictMessage(classes, conflict), code: CONFLICT };
  });
}

/** The `kbach.lint` levels. "ignore" isn't here, so its problems aren't shown. */
const SEVERITIES: Record<string, vscode.DiagnosticSeverity> = {
  error: vscode.DiagnosticSeverity.Error,
  warning: vscode.DiagnosticSeverity.Warning,
  info: vscode.DiagnosticSeverity.Information,
  hint: vscode.DiagnosticSeverity.Hint,
};

export async function checkDocument(document: vscode.TextDocument, collection: vscode.DiagnosticCollection): Promise<void> {
  if (!LANGUAGES.includes(document.languageId)) return;
  if (!isKbachDocument(document)) {
    collection.delete(document.uri); // it may have warnings from when it was one
    return;
  }

  const problems = await findProblems(document);
  if (!problems) return;

  const lint = vscode.workspace.getConfiguration('kbach.lint', document.uri);
  const diagnostics: vscode.Diagnostic[] = [];
  for (const { rule, range, message, code } of problems) {
    const severity = SEVERITIES[lint.get<string>(rule, 'warning')];
    if (severity === undefined) continue;
    const diagnostic = new vscode.Diagnostic(range, message, severity);
    diagnostic.source = 'kbach';
    if (code) diagnostic.code = code;
    diagnostics.push(diagnostic);
  }
  collection.set(document.uri, diagnostics);
}
