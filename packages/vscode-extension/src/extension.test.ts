// The whole extension, in a stand-in for VS Code (test/fakeVscode.ts).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CodeActionKind, Color, editor, openDocument, Range, Uri, workspace, type Diagnostic, type FakeDocument } from '../test/fakeVscode';
import { activate } from './extension';

const root = mkdtempSync(join(tmpdir(), 'kbach-extension-'));

function writeProjectFile(name: string, text: string): string {
  const file = join(root, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

const component = (classes: string) => `export const A = () => <div className="${classes}" />;\n`;

/** Opens a file and waits until the extension has checked it. */
async function open(name: string, text: string): Promise<FakeDocument> {
  const document = openDocument(join(root, name), text);
  await checked();
  return document;
}
const checked = () => new Promise((resolve) => setTimeout(resolve, 450));

const problemsOf = (document: FakeDocument): Diagnostic[] => editor.diagnostics.get(document.uri.fsPath) ?? [];
const messagesOf = (document: FakeDocument) => problemsOf(document).map(({ message }) => message);

function positionOf(document: FakeDocument, text: string) {
  return document.positionAt(document.text.indexOf(text) + 1);
}

beforeAll(() => {
  writeProjectFile('web/package.json', '{ "dependencies": { "kbach-react": "1" } }');
  writeProjectFile('web/kbach.config.js', "module.exports = { compose: { btn: 'px-4 py-2' } };");
  writeProjectFile('phone/package.json', '{ "dependencies": { "kbach-react-native": "1", "react-native": "1" } }');
  writeProjectFile('broken/package.json', '{ "dependencies": { "kbach-react": "1" } }');
  writeProjectFile('broken/kbach.config.js', 'module.exports = {{{');
  writeProjectFile('other/package.json', '{ "name": "other" }');
  editor.stylesheets = [writeProjectFile('web/own.css', '.card { color: red }')];
  workspace.workspaceFolders = [{ uri: Uri.file(root) }];
  activate({ subscriptions: [], extension: { packageJSON: { version: '0.0.1' } } } as never);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('warnings', () => {
  it('flags a typo and a conflict, and not a class from the project’s CSS or config', async () => {
    const document = await open('web/warnings.tsx', component('btn card itms-center p-4 p-6'));
    expect(messagesOf(document)).toEqual([
      'Unknown Kbach class "itms-center". Did you mean "items-center"?',
      expect.stringContaining('"p-4" and "p-6" set the same CSS'),
      expect.stringContaining('"p-6" and "p-4" set the same CSS'),
    ]);
  });

  it('flags a web-only class in a React Native project only, until the command turns that off', async () => {
    expect(messagesOf(await open('web/grid.tsx', component('grid')))).toEqual([]);
    const phone = await open('phone/grid.tsx', component('grid'));
    expect(messagesOf(phone)).toEqual([expect.stringContaining('"grid" does nothing on React Native')]);

    await editor.commands.get('kbach.toggleNativeWarnings')!(phone.uri);
    editor.settingsChanged.fire({ affectsConfiguration: () => true });
    await checked();
    expect(messagesOf(phone)).toEqual([]);
    await editor.commands.get('kbach.toggleNativeWarnings')!(phone.uri);
  });

  it('goes away with the document', async () => {
    const document = await open('web/closed.tsx', component('flexx'));
    expect(problemsOf(document)).toHaveLength(1);
    editor.closed.fire(document);
    expect(problemsOf(document)).toEqual([]);
  });
});

describe('the lightbulb', () => {
  const actionsFor = (document: FakeDocument, range: Range, context: object = {}) =>
    editor.codeActions.provideCodeActions(document, range, { diagnostics: [], ...context });

  it('fixes a typo inside a variant group without repeating the variant', async () => {
    const document = await open('web/typo.tsx', component('hover:(bg-blue-500 mt-2)'));
    const [problem] = problemsOf(document);
    const actions = await actionsFor(document, problem!.range, { diagnostics: [problem] });
    const fix = actions.find((action: { title: string }) => action.title === 'Replace with "bg-blue-6"');
    expect(fix.edit.edits).toEqual([{ range: problem!.range, newText: 'bg-blue-6' }]);
  });

  it('groups variants, and fixes every typo on save', async () => {
    const document = await open('web/group.tsx', component('hover:flex hover:mt-2 flexx itms-center'));
    const cursor = positionOf(document, 'hover:flex');
    const titles = (await actionsFor(document, new Range(cursor, cursor))).map((action: { title: string }) => action.title);
    expect(titles).toEqual(['Group the 2 "hover:" classes into hover:(…)']);

    const onSave = await actionsFor(document, new Range(cursor, cursor), { only: CodeActionKind.SourceFixAll.append('kbach') });
    expect(onSave).toHaveLength(1);
    expect(onSave[0].edit.edits.map(({ newText }: { newText: string }) => newText)).toEqual(['flex', 'items-center']);
  });
});

describe('suggestions, hovers and colors', () => {
  const suggestionsAt = async (document: FakeDocument, text: string): Promise<string[]> => {
    const end = document.positionAt(document.text.indexOf(text) + text.length);
    return (await editor.completion.provideCompletionItems(document, end)).map(({ label }: { label: string }) => label);
  };

  it('suggests classes and compose names in a class string, colors after bg-, and nothing elsewhere', async () => {
    const document = await open('web/suggest.tsx', component('bg-'));
    expect(await suggestionsAt(document, 'className="')).toEqual(expect.arrayContaining(['flex', 'hover:', 'btn']));
    const colors = await suggestionsAt(document, 'className="bg-');
    expect(colors).toContain('blue-6');
    expect(colors).not.toContain('flex');
    expect(await suggestionsAt(document, 'export const')).toEqual([]);
  });

  it('shows a class’s CSS, what a compose name stands for, and where your own class is from', async () => {
    const document = await open('web/hover.tsx', component('mt-2 btn card'));
    const hoverOn = async (name: string) => (await editor.hover.provideHover(document, positionOf(document, name))).contents.value;
    expect(await hoverOn('mt-2')).toContain('margin-top');
    expect(await hoverOn('btn')).toContain('**btn** (`compose` in kbach.config.js): `px-4 py-2`');
    expect(await hoverOn('card')).toContain('from your own CSS');
  });

  it('rewrites a color in brackets, and leaves palette names alone', async () => {
    const document = await open('web/color.tsx', component('bg-blue-6 dark:text-[#ff0000]'));
    const colors = await editor.colors.provideDocumentColors(document);
    expect(colors).toHaveLength(1);
    const [blue] = editor.colors.provideColorPresentations(new Color(0, 0, 1, 1), { document, range: colors[0].range });
    expect(blue.label).toBe('dark:text-[#0000ff]');
  });
});

describe('the status bar', () => {
  it('says whether Kbach works in the open file', async () => {
    await open('web/on.tsx', component('flex'));
    expect(editor.statusItem.text).toBe('$(check) Kbach');
    await open('other/off.tsx', component('flex'));
    expect(editor.statusItem.text).toBe('$(circle-slash) Kbach');
    await open('web/notes.md', '# Notes');
    expect(editor.statusItem.visible).toBe(false);
  });

  it('warns once about a config that doesn’t load, until it’s fixed', async () => {
    await open('broken/a.tsx', component('flex'));
    await open('broken/b.tsx', component('flex'));
    expect(editor.statusItem.text).toBe('$(warning) Kbach');
    expect(editor.messages.filter((message) => message.includes("kbach.config.js didn't load"))).toHaveLength(1);

    const config = writeProjectFile('broken/kbach.config.js', 'module.exports = {};');
    editor.saved.fire({ uri: Uri.file(config) });
    await checked();
    expect(editor.statusItem.text).toBe('$(check) Kbach');
  });
});
