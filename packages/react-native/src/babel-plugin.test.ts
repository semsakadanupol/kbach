import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const kbachBabelPlugin = require('./babel-plugin.js');

// Calls the plugin's pre(file) hook with a small fake `file`, without running Babel.
function fakeFile(filename: string, existingComments: { type: string; value: string }[] = []) {
  return {
    opts: { filename },
    ast: { comments: existingComments, program: { body: [] as unknown[] } },
  };
}

describe('babel-plugin (react-native) — jsxImportSource pragma', () => {
  it('injects the jsxImportSource pragma for a user file', () => {
    const plugin = kbachBabelPlugin();
    const file = fakeFile('/app/src/App.tsx');
    plugin.pre(file);
    expect(file.ast.comments[0]!.value).toContain('@jsxImportSource @kbach/react-native');
  });

  it('does not inject a pragma for a node_modules file', () => {
    const plugin = kbachBabelPlugin();
    const file = fakeFile('/app/node_modules/some-lib/index.js');
    plugin.pre(file);
    expect(file.ast.comments).toHaveLength(0);
  });

  it('does not inject a duplicate pragma if one is already present', () => {
    const plugin = kbachBabelPlugin();
    const file = fakeFile('/app/src/App.tsx', [{ type: 'CommentLine', value: ' @jsxImportSource react' }]);
    plugin.pre(file);
    expect(file.ast.comments).toHaveLength(1);
  });

  it('does not touch a Metro/Expo virtual module (a NUL byte embedded mid-path)', () => {
    // Metro passes virtual modules as "<projectRoot>\\\0polyfill:...", with the NUL in the middle.
    // Adding a require there crashes the app at startup.
    const plugin = kbachBabelPlugin();
    const file = fakeFile('/app/\0polyfill:external-require');
    plugin.pre(file);
    expect(file.ast.comments).toHaveLength(0);
    expect(file.ast.program.body).toHaveLength(0);
  });
});

describe('babel-plugin (react-native) — kbach.config.js auto-application', () => {
  let dir: string;

  beforeEach(() => {
    kbachBabelPlugin._resetForTests();
  });

  afterEach(() => {
    kbachBabelPlugin._resetForTests();
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it('injects an applyKbachConfig() call when kbach.config.js exists at configRoot', () => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-babel-test-'));
    writeFileSync(join(dir, 'kbach.config.js'), "module.exports = { extend: { colors: { brand: '#ff6b35' } } };");

    const plugin = kbachBabelPlugin(undefined, { configRoot: dir });
    const file = fakeFile(join(dir, 'App.tsx'));
    plugin.pre(file);

    expect(file.ast.program.body).toHaveLength(1);
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const generate = require('@babel/generator').default;
    const code = generate(file.ast.program.body[0]).code;
    expect(code).toContain('applyKbachConfig');
    expect(code).toContain('kbach.config.js');
  });

  it('gives each file its OWN AST statement node, never the same shared reference', () => {
    // Each file must get its own node. A shared node gets changed by Babel and Metro rejects it.
    dir = mkdtempSync(join(tmpdir(), 'kbach-babel-test-'));
    writeFileSync(join(dir, 'kbach.config.js'), 'module.exports = {};');

    const plugin = kbachBabelPlugin(undefined, { configRoot: dir });
    const fileA = fakeFile(join(dir, 'A.tsx'));
    const fileB = fakeFile(join(dir, 'B.tsx'));
    plugin.pre(fileA);
    plugin.pre(fileB);

    expect(fileA.ast.program.body[0]).not.toBe(fileB.ast.program.body[0]);
  });

  it('does not inject the auto-apply statement into kbach.config.js itself', () => {
    // The config file must never require itself.
    dir = mkdtempSync(join(tmpdir(), 'kbach-babel-test-'));
    writeFileSync(join(dir, 'kbach.config.js'), 'module.exports = {};');

    const plugin = kbachBabelPlugin(undefined, { configRoot: dir });
    const configFile = fakeFile(join(dir, 'kbach.config.js'));
    plugin.pre(configFile);

    expect(configFile.ast.program.body).toHaveLength(0);
  });
});
