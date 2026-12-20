import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findApps } from './monorepo';

describe('findApps', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-cli-monorepo-test-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  function app(path: string, deps: Record<string, string>, files: string[] = []) {
    const at = join(dir, path);
    mkdirSync(at, { recursive: true });
    writeFileSync(join(at, 'package.json'), JSON.stringify({ dependencies: deps }));
    for (const f of files) writeFileSync(join(at, f), '');
  }

  it('lists the apps of the workspaces package.json names', () => {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ workspaces: ['apps/*', 'tools/cli'] }));
    app('apps/web', { react: '19.0.0', vite: '6.0.0' }, ['vite.config.ts']);
    app('apps/mobile', { expo: '52.0.0' });
    app('apps/lib', { lodash: '4.0.0' });
    app('tools/cli', { next: '15.0.0', react: '19.0.0' });
    expect(findApps(dir).map((a) => [a.path, a.framework])).toEqual([
      ['apps/mobile', 'expo'],
      ['apps/web', 'vite'],
      ['tools/cli', 'next'],
    ]);
  });

  it('reads pnpm-workspace.yaml, and looks in apps/ and packages/ without either', () => {
    writeFileSync(join(dir, 'pnpm-workspace.yaml'), "packages:\n  - 'sites/*'\n");
    app('sites/docs', { next: '15.0.0', react: '19.0.0' });
    expect(findApps(dir).map((a) => a.path)).toEqual(['sites/docs']);

    rmSync(join(dir, 'pnpm-workspace.yaml'));
    app('packages/app', { expo: '52.0.0' });
    expect(findApps(dir).map((a) => a.path)).toEqual(['packages/app']);
  });
});
