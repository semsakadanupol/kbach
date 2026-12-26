import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isReactNativeProject, nativeUnsupportedReason, toggleNativeLevel } from './nativeUnsupported';

describe('isReactNativeProject', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-vscode-rn-test-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('is false for a plain web project', () => {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { react: '^19.0.0', vite: '^5.0.0' } }));
    expect(isReactNativeProject(dir)).toBe(false);
  });

  it('is true for an expo dependency', () => {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ dependencies: { expo: '~51.0.0' } }));
    expect(isReactNativeProject(dir)).toBe(true);
  });

  it('finds a react-native package.json from a nested src directory (monorepo case)', () => {
    // The edited file is deep below its package's root.
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { 'react-native': '^0.87.0' } }));
    const nested = join(dir, 'src', 'components');
    mkdirSync(nested, { recursive: true });
    expect(isReactNativeProject(nested)).toBe(true);
  });

  it('prefers the nearest package.json over a further-up one (monorepo root has no react-native dep)', () => {
    // A monorepo: the root has neither dependency, the nested package does.
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ devDependencies: { turbo: '^2.0.0' } }));
    const appDir = join(dir, 'packages', 'mobile');
    mkdirSync(appDir, { recursive: true });
    writeFileSync(join(appDir, 'package.json'), JSON.stringify({ dependencies: { expo: '~51.0.0' } }));
    expect(isReactNativeProject(join(appDir, 'src'))).toBe(true);
  });
});

describe('nativeUnsupportedReason', () => {
  it('flags group-* modifiers', () => {
    expect(nativeUnsupportedReason('group-hover:bg-red-6')).toContain('group-hover:');
  });

  it('flags container-query (@) modifiers', () => {
    expect(nativeUnsupportedReason('@sm:flex')).toContain('@sm:');
  });

  it('flags before:/after: pseudo-element modifiers', () => {
    expect(nativeUnsupportedReason('before:content-[Hi]')).toContain('before:');
    expect(nativeUnsupportedReason('after:block')).toContain('after:');
  });

  it('flags grid base utilities', () => {
    expect(nativeUnsupportedReason('grid-cols-3')).toContain('grid-cols-3');
    expect(nativeUnsupportedReason('col-span-2')).toContain('col-span-2');
  });

  it('flags the other web-only utilities and variants', () => {
    for (const token of [
      'animate-fade-in', 'hover:animate-spin', '-animate-delay-100', 'stagger-100', 'pt-safe', 'bottom-safe-or-4', '-mt-safe', 'h-screen-safe', 'h-safe-top',
      'p-fluid-8', 'text-fluid-4xl', 'anchor/menu', 'anchored', 'anchor-bottom-start', 'min-w-anchor', 'corner-squircle', 'clip-star', 'text-stroke-2', 'text-gradient',
      'stuck:shadow-lg', 'not-snapped:opacity-50', 'scrollable-top:block',
    ]) {
      expect(nativeUnsupportedReason(token), token).not.toBeNull();
    }
  });

  it('does not take similar names for them', () => {
    for (const token of ['items-center-safe', 'justify-end-safe', 'text-2xl', 'bg-clip-text', 'rounded-lg', 'h-screen', 'w-full']) {
      expect(nativeUnsupportedReason(token), token).toBeNull();
    }
  });

  it('does not flag ordinary, fully-supported native modifiers', () => {
    expect(nativeUnsupportedReason('dark:bg-blue-6')).toBeNull();
    expect(nativeUnsupportedReason('hover:bg-blue-7')).toBeNull();
    expect(nativeUnsupportedReason('sm:flex')).toBeNull();
    expect(nativeUnsupportedReason('active:bg-blue-8')).toBeNull();
  });

  it('does not flag the plain "container" utility (which DOES work on native)', () => {
    // Distinct from the @container query VARIANT, which doesn't — see
    // root AGENTS.md's own extend.container note.
    expect(nativeUnsupportedReason('container')).toBeNull();
  });

  it('does not flag ordinary classes at all', () => {
    expect(nativeUnsupportedReason('flex')).toBeNull();
    expect(nativeUnsupportedReason('p-4')).toBeNull();
    expect(nativeUnsupportedReason('bg-blue-6')).toBeNull();
  });
});

describe('toggleNativeLevel', () => {
  it('turns the warnings off in the workspace when nothing is set', () => {
    expect(toggleNativeLevel({})).toEqual({ level: 'workspace', value: 'ignore', on: false });
    expect(toggleNativeLevel({ globalValue: 'error' })).toEqual({ level: 'workspace', value: 'ignore', on: false });
  });

  it('turns them back on by taking its value away, so the user level shows again', () => {
    expect(toggleNativeLevel({ workspaceValue: 'ignore' })).toEqual({ level: 'workspace', value: undefined, on: true });
    expect(toggleNativeLevel({ globalValue: 'hint', workspaceValue: 'ignore' })).toEqual({ level: 'workspace', value: undefined, on: true });
  });

  it('writes warning when the level above says ignore too, or taking it away would change nothing', () => {
    expect(toggleNativeLevel({ globalValue: 'ignore' })).toEqual({ level: 'workspace', value: 'warning', on: true });
    expect(toggleNativeLevel({ globalValue: 'ignore', workspaceValue: 'ignore' })).toEqual({ level: 'workspace', value: 'warning', on: true });
  });

  it("writes to the folder's settings when the folder sets it, so the write isn't hidden", () => {
    expect(toggleNativeLevel({ workspaceValue: 'warning', workspaceFolderValue: 'ignore' })).toEqual({ level: 'workspaceFolder', value: undefined, on: true });
    expect(toggleNativeLevel({ workspaceValue: 'ignore', workspaceFolderValue: 'ignore' })).toEqual({ level: 'workspaceFolder', value: 'warning', on: true });
    expect(toggleNativeLevel({ workspaceFolderValue: 'info' })).toEqual({ level: 'workspaceFolder', value: 'ignore', on: false });
  });
});
