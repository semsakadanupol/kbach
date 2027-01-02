import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectPackageManager, installCommand, packageSpec, runScriptCommand } from './pm';

describe('detectPackageManager', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-cli-pm-test-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('defaults to npm when no lockfile is present', () => {
    expect(detectPackageManager(dir)).toBe('npm');
  });

  it('detects pnpm from pnpm-lock.yaml', () => {
    writeFileSync(join(dir, 'pnpm-lock.yaml'), '');
    expect(detectPackageManager(dir)).toBe('pnpm');
  });

  it('detects npm from package-lock.json', () => {
    writeFileSync(join(dir, 'package-lock.json'), '');
    expect(detectPackageManager(dir)).toBe('npm');
  });

  it('finds a lockfile at the monorepo root when run from a nested app directory', () => {
    // In a monorepo the lockfile is at the root, not in the app's folder.
    writeFileSync(join(dir, 'pnpm-lock.yaml'), '');
    const nested = join(dir, 'apps', 'mobile');
    mkdirSync(nested, { recursive: true });
    expect(detectPackageManager(nested)).toBe('pnpm');
  });

  it('prefers a lockfile in the project\'s own directory over one further up', () => {
    writeFileSync(join(dir, 'yarn.lock'), '');
    const nested = join(dir, 'apps', 'mobile');
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(nested, 'pnpm-lock.yaml'), '');
    expect(detectPackageManager(nested)).toBe('pnpm');
  });
});

describe('which version is installed', () => {
  it("adds a beta CLI's tag to Kbach's packages only, and none for a stable one", () => {
    expect(packageSpec('kbach-react', '0.0.1-beta.3')).toBe('kbach-react@beta');
    expect(packageSpec('babel-preset-expo', '0.0.1-beta.3')).toBe('babel-preset-expo');
    expect(packageSpec('kbach-react', '0.0.1')).toBe('kbach-react');
  });
});

describe('commands to show', () => {
  it('spells install and run the way each package manager does', () => {
    expect(installCommand('npm', 'kbach-react')).toBe('npm install kbach-react');
    expect(installCommand('yarn', 'x', true)).toMatch(/^yarn add x -(D|-dev)$/);
    expect(runScriptCommand('npm', 'dev')).toBe('npm run dev');
    expect(runScriptCommand('pnpm', 'dev')).toBe('pnpm dev');
  });
});
