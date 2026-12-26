import { describe, it, expect } from 'vitest';
import { classesWithOffsets } from '@kbach/react/tools';
import { findConflicts, conflictMessage, escapeClass, cssShape } from './conflicts';
import { resolveToken, DEFAULT_THEME_JSON } from './engine';
import { nativeUnsupportedReason } from './nativeUnsupported';

// the real engine, default theme, the way runDiagnostics calls it
const resolve = (cls: string) => resolveToken(cls, DEFAULT_THEME_JSON).rules;
const conflicting = (s: string, reactNative = false) => {
  const classes = classesWithOffsets(s).map((c) => c.cls);
  const webOnly = reactNative ? (cls: string) => nativeUnsupportedReason(cls) !== null : undefined;
  return findConflicts(classes, resolve, webOnly).map((c) => classes[c.index]);
};

describe('findConflicts in a React Native project', () => {
  it("leaves a web-only class and its phone fallback alone: they're the phone's and the web's", () => {
    for (const pair of ['text-4xl text-fluid-6xl', 'text-base text-fluid-lg', 'gap-4 gap-fluid-4/12', 'p-4 p-fluid-8']) {
      expect(conflicting(pair, true)).toEqual([]);
      expect(conflicting(pair)).toEqual(pair.split(' ')); // on the web alone, one of them does nothing
    }
  });

  it('still flags two phone classes, or two web-only ones, in the same string', () => {
    expect(conflicting('text-4xl text-fluid-6xl text-5xl', true)).toEqual(['text-4xl', 'text-5xl']);
    expect(conflicting('p-fluid-4 p-4 p-fluid-8', true)).toEqual(['p-fluid-4', 'p-fluid-8']);
  });
});

describe('findConflicts (real engine)', () => {
  it('flags two classes that set the same property', () => {
    expect(conflicting('p-4 m-2 p-6')).toEqual(['p-4', 'p-6']);
    expect(conflicting('flex grid items-center')).toEqual(['flex', 'grid']);
    expect(conflicting('ring-2 ring-4')).toEqual(['ring-2', 'ring-4']);
    expect(conflicting('bg-blue-6 bg-red-6/50')).toEqual(['bg-blue-6', 'bg-red-6/50']);
  });

  it('flags them under the same variants, also across a variant group', () => {
    expect(conflicting('hover:bg-red-6 p-4 hover:(bg-blue-6 shadow-lg)')).toEqual(['hover:bg-red-6', 'hover:bg-blue-6']);
    expect(conflicting('md:(p-4) md:p-8 lg:p-12')).toEqual(['md:p-4', 'md:p-8']);
  });

  it('flags the same class written twice', () => {
    const classes = ['p-4', 'm-2', 'p-4'];
    const found = findConflicts(classes, resolve);
    expect(found.map((c) => c.index)).toEqual([0, 2]);
    expect(found.every((c) => c.duplicate)).toBe(true);
    expect(conflictMessage(classes, found[0]!)).toBe('"p-4" is written more than once in this class list.');
  });

  it('leaves classes alone that are meant to combine, or apply in different conditions', () => {
    expect(conflicting('text-lg leading-7')).toEqual([]);
    expect(conflicting('shadow-lg ring-2')).toEqual([]);
    expect(conflicting('p-4 px-6')).toEqual([]);
    expect(conflicting('p-4 hover:p-6 md:p-8 dark:p-2')).toEqual([]);
    expect(conflicting('p-4 p-6!')).toEqual([]);
    expect(conflicting('bg-gradient-to-r from-blue-5 to-purple-6')).toEqual([]);
    expect(conflicting('before:content-[\'\'] after:content-[\'\']')).toEqual([]);
  });

  it('compares animate-* by its animation, not the @keyframes it brings', () => {
    expect(conflicting('animate-spin animate-pulse')).toEqual(['animate-spin', 'animate-pulse']);
  });

  it('skips a class the engine doesn’t know', () => {
    expect(conflicting('p-4 not-a-class not-a-class')).toEqual([]);
  });

  it('says which properties they share', () => {
    const classes = ['p-4', 'p-6'];
    expect(conflictMessage(classes, findConflicts(classes, resolve)[0]!)).toBe('"p-4" and "p-6" set the same CSS (padding), so only one of them applies.');
  });
});

describe('escapeClass', () => {
  it('escapes as the engine does, so every class’s own selector is found in its rule', () => {
    for (const cls of ['hover:bg-blue-6', '2xl:p-4', 'w-1/2', '[&_p]:mt-2', 'sm:text-lg!', 'text-[14px]', '-mt-2', '*:p-2']) {
      expect(cssShape(cls, resolve(cls)), cls).not.toBeNull();
    }
    expect(escapeClass('2xl:p-4')).toBe('\\32 xl\\:p-4');
  });
});
