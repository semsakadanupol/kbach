import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clearDetectionCache, detectFile, importsKbach } from './detectFile';

describe('detectFile', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-vscode-detect-test-'));
    mkdirSync(join(dir, '.git')); // the walk up stops here, not in the real temp folder
    clearDetectionCache();
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function project(path: string, deps: Record<string, string>, files: string[] = []) {
    const at = join(dir, path);
    mkdirSync(join(at, 'src'), { recursive: true });
    writeFileSync(join(at, 'package.json'), JSON.stringify({ dependencies: deps }));
    for (const f of files) writeFileSync(join(at, f), '');
    return join(at, 'src', 'App.tsx');
  }

  it('works in a project with an @kbach/ package or a kbach.config.js', () => {
    expect(detectFile(project('a', { '@kbach/react': '1.0.0' }), 'typescriptreact', '')).toMatchObject({ active: true, reason: '@kbach/react in package.json' });
    expect(detectFile(project('b', { react: '19.0.0' }, ['kbach.config.js']), 'typescriptreact', '').active).toBe(true);
  });

  it('stays off in a project without Kbach, even inside a monorepo that has it', () => {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { '@kbach/react': '1.0.0' } }));
    const tailwindApp = project('apps/site', { react: '19.0.0', tailwindcss: '4.0.0' });
    expect(detectFile(tailwindApp, 'typescriptreact', '<div className="p-4" />').active).toBe(false);
  });

  it('looks past a package.json with no dependencies', () => {
    const file = project('app', { '@kbach/react-native': '1.0.0' });
    writeFileSync(join(dir, 'app', 'src', 'package.json'), JSON.stringify({ type: 'module' }));
    expect(detectFile(file, 'typescriptreact', '').active).toBe(true);
  });

  it('is on in any file that imports @kbach/, and off in one that only mentions it', () => {
    const file = project('plain', { react: '19.0.0' });
    expect(detectFile(file, 'typescriptreact', "import { kb } from '@kbach/react';").active).toBe(true);
    expect(detectFile(file, 'typescriptreact', "const name = '@kbach/react';").active).toBe(false);
    expect(detectFile(null, 'javascript', "const { kb } = require('@kbach/react');").active).toBe(true);
  });

  it('leaves dependencies, build output and generated files alone', () => {
    const app = project('app', { '@kbach/react': '1.0.0' });
    for (const file of ['node_modules/x/index.js', 'dist/app.js', '.next/server/page.js', 'src/vendor.min.js', 'src/types.d.ts']) {
      expect(detectFile(join(dir, 'app', file), 'javascript', '').active, file).toBe(false);
    }
    expect(detectFile(app, 'typescriptreact', '').active).toBe(true);
  });

  it('checks an HTML page by what it loads, and only reads its own languages', () => {
    const page = join(dir, 'index.html');
    expect(detectFile(page, 'html', '<script src="https://cdn.jsdelivr.net/npm/@kbach/browser"></script>').active).toBe(true);
    expect(detectFile(page, 'html', '<link rel="stylesheet" href="bootstrap.css">').active).toBe(false);
    expect(detectFile(join(dir, 'x.vue'), 'vue', '').active).toBe(false);
  });

  it('works everywhere with kbach.detect "always", except in dependencies', () => {
    const file = project('plain', { react: '19.0.0' });
    expect(detectFile(file, 'typescriptreact', '', { always: true }).active).toBe(true);
    expect(detectFile(join(dir, 'node_modules', 'a.js'), 'javascript', '', { always: true }).active).toBe(false);
  });
});

describe('importsKbach', () => {
  it('reads import, export from, require and dynamic import', () => {
    expect(importsKbach("import '@kbach/react/kbach.css';")).toBe(true);
    expect(importsKbach("export { kb } from '@kbach/react';")).toBe(true);
    expect(importsKbach("const m = await import('@kbach/browser');")).toBe(true);
    expect(importsKbach('// see @kbach/react')).toBe(false);
  });
});
