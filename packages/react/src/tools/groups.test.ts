// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { classesWithOffsets } from './groups';
import { expandGroups } from '../vite-plugin/wasmNode';

// The editors' view of variant groups (tools/groups.ts) agrees with the engine's expander on
// every case the engine and its Expo Go port share, and points at each class's own text.
const shared = JSON.parse(readFileSync(join(__dirname, '../../../core-engine/tests/variant-groups.json'), 'utf-8')) as { cases: [string, string][] };
const words = (s: string) => s.split(/\s+/).filter(Boolean);

describe('classesWithOffsets', () => {
  it.each(shared.cases)('%j: the engine’s classes', (input, expected) => {
    expect(classesWithOffsets(input).map((c) => c.cls)).toEqual(words(expected));
    expect(words(expandGroups(input))).toEqual(words(expected));
  });

  it('points at each class’s own text, with base added', () => {
    const s = 'p-4 hover:(bg-blue-7 dark:(text-white)) m-2';
    const found = classesWithOffsets(s, 100);
    expect(found.map((c) => c.cls)).toEqual(['p-4', 'hover:bg-blue-7', 'hover:dark:text-white', 'm-2']);
    expect(found.map((c) => s.slice(c.start - 100, c.end - 100))).toEqual(['p-4', 'bg-blue-7', 'text-white', 'm-2']);
  });
});
