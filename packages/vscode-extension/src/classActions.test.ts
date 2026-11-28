import { describe, it, expect } from 'vitest';
import { classesWithOffsets } from '@kbach/react/tools';
import { groupVariantAt, ungroupAt, removeClassAt, applyEdit } from './classActions';

const at = (text: string, word: string) => text.indexOf(word) + 1;
const classes = (s: string) => classesWithOffsets(s).map((c) => c.cls).sort();

describe('groupVariantAt', () => {
  it('groups every class with the variant under the cursor, in the first one’s place', () => {
    const s = 'p-4 hover:bg-blue-7 rounded-lg hover:shadow-lg hover:scale-105';
    const r = groupVariantAt(s, at(s, 'hover:shadow'))!;
    expect(r.variant).toBe('hover');
    expect(r.count).toBe(3);
    expect(applyEdit(s, r.edit)).toBe('p-4 hover:(bg-blue-7 shadow-lg scale-105) rounded-lg');
  });

  it('keeps the classes the same, and keeps the rest of a multi-line string as written', () => {
    const s = '\n  flex\n  dark:bg-slate-11 gap-2\n  dark:hover:underline\n';
    const out = applyEdit(s, groupVariantAt(s, at(s, 'dark:bg'))!.edit);
    expect(out).toBe('\n  flex\n  dark:(bg-slate-11 hover:underline) gap-2\n');
    expect(classes(out)).toEqual(classes(s));
  });

  it('merges a group of the same variant, and important classes keep their own !', () => {
    const s = 'hover:(bg-blue-7 shadow-lg) p-4 hover:scale-105! hover:dark:(text-white)';
    const out = applyEdit(s, groupVariantAt(s, at(s, 'hover:scale'))!.edit);
    expect(out).toBe('hover:(bg-blue-7 shadow-lg scale-105! dark:(text-white)) p-4');
    expect(classes(out)).toEqual(classes(s));
  });

  it('offers nothing with one class of the variant, no variant, or only an important group', () => {
    expect(groupVariantAt('p-4 hover:bg-blue-7', at('p-4 hover:bg-blue-7', 'hover'))).toBeNull();
    expect(groupVariantAt('p-4 m-2', 1)).toBeNull();
    const s = 'hover:(p-4)! hover:m-2';
    expect(groupVariantAt(s, at(s, 'hover:m'))).toBeNull();
  });

  it('reads an arbitrary variant as one variant', () => {
    const s = '[&:hover]:p-4 [&:hover]:m-2';
    expect(applyEdit(s, groupVariantAt(s, 1)!.edit)).toBe('[&:hover]:(p-4 m-2)');
    expect(classes(applyEdit(s, groupVariantAt(s, 1)!.edit))).toEqual(classes(s));
  });
});

describe('ungroupAt', () => {
  it('writes a group out one level, the exact reverse of grouping', () => {
    const s = 'p-4 hover:(bg-blue-7 dark:(text-white)) m-2';
    const r = ungroupAt(s, at(s, 'bg-blue'))!;
    expect(r.prefix).toBe('hover:');
    expect(applyEdit(s, r.edit)).toBe('p-4 hover:bg-blue-7 hover:dark:(text-white) m-2');
    expect(classes(applyEdit(s, r.edit))).toEqual(classes(s));
  });

  it('carries an important group’s ! to each class, and handles several variants and newlines', () => {
    const s = 'md:dark:(\n  px-8 py-3!\n)!';
    expect(applyEdit(s, ungroupAt(s, at(s, 'px'))!.edit)).toBe('md:dark:px-8! md:dark:py-3!');
    expect(classes(applyEdit(s, ungroupAt(s, at(s, 'px'))!.edit))).toEqual(classes(s));
  });

  it('offers nothing outside a group, or for something that only looks like one', () => {
    expect(ungroupAt('p-4 hover:bg-blue-7', 6)).toBeNull();
    expect(ungroupAt('p-(--x) bg-[url(a.png)]', 2)).toBeNull();
    expect(ungroupAt('hover:(a b)c', 3)).toBeNull();
  });
});

describe('removeClassAt', () => {
  const remove = (s: string, word: string, nth = 0) => {
    let i = -1;
    for (let k = 0; k <= nth; k++) i = s.indexOf(word, i + 1);
    return applyEdit(s, removeClassAt(s, i, i + word.length));
  };
  it('removes a class and one side’s space', () => {
    expect(remove('p-4 m-2 p-6', 'p-4')).toBe('m-2 p-6');
    expect(remove('p-4 m-2 p-6', 'p-6')).toBe('p-4 m-2');
    expect(remove('p-4 m-2 p-6', 'm-2')).toBe('p-4 p-6');
  });
  it('removes a class inside a group, and the group when it empties', () => {
    expect(remove('hover:(p-4 p-6) m-2', 'p-6')).toBe('hover:(p-4) m-2');
    expect(remove('m-2 hover:(p-4) p-6', 'p-4')).toBe('m-2 p-6');
    expect(remove('m-2 hover:(dark:(p-4))! p-6', 'p-4')).toBe('m-2 p-6');
    expect(remove('m-2 hover:(dark:(p-4) m-1)', 'p-4')).toBe('m-2 hover:(m-1)');
  });
});
