import { describe, it, expect } from 'vitest';
import { tmpdir } from 'os';
import { join } from 'path';
import { extractClassCandidates, extractClassStrings, isScannedSourceFile, scanUsedTags } from './scan';

describe('extractClassStrings', () => {
  // The patterns the docs teach for classes that change. If one stops being found, the docs are
  // wrong.
  it('finds the dynamic-class patterns the docs teach, and not a glued-together name', () => {
    const code = [
      // a choice right in className
      "<div className={status === 'error' ? 'bg-red-6' : 'bg-green-6'} />",
      // a lookup table in backticks: any backtick string is read
      'const BADGE = { info: `bg-sky-6`, warn: `bg-amber-6` };',
      // clsx() in the table works too
      "const SIZE = { sm: clsx('text-sm'), lg: clsx('text-lg') };",
      // glued from pieces: never a whole class
      "<p className={'text-' + tone + '-6'} />",
      // a plain quoted string outside className, clsx() and backticks: not read
      "const PLAIN = { info: 'bg-violet-6' };",
    ].join('\n');
    const found = extractClassStrings(code);
    expect(found).toEqual(expect.arrayContaining(['bg-red-6', 'bg-green-6', 'bg-sky-6', 'bg-amber-6', 'text-sm', 'text-lg']));
    expect(found.some((c) => /^text-\w+-6$/.test(c))).toBe(false);
    expect(found).not.toContain('bg-violet-6');
  });

  it('extracts a simple string className attribute', () => {
    const code = `<div className="bg-blue-6 p-4" />`;
    expect(extractClassStrings(code)).toEqual(expect.arrayContaining(['bg-blue-6', 'p-4']));
  });

  it('keeps every class shape the engine takes, the CSS-variable shorthand included', () => {
    // A parenthesis outside brackets must not drop the token: `p-(--gap)` and every other
    // `(--var)` form reach the engine.
    const classes = [
      'p-(--gap)', 'text-(length:--size)', 'bg-blue-6/(--o)', 'supports-(--x):flex', 'shadow-(color:--c)', 'transform-(--t)', 'list-(--l)',
      'bg-linear-(--g)', 'mask-y-to-(--m)', 'hover:bg-(--c)/50',
      'bg-blue-6/[0.37]', 'bg-white/2.5', '@container-size/main', '[@media(min-width:900px)]:flex', 'bg-linear-to-r/[in_hsl_longer_hue]',
      'text-[14px]/[20px]', '*:data-[x]:flex', 'w-[--spacing(4)]', '-scale-x-100', 'not-dark:flex', 'shadow-xl/20', 'aspect-3/2',
    ];
    const code = `<div className="${classes.join(' ')}" />`;
    expect(extractClassStrings(code)).toEqual(expect.arrayContaining(classes));
    // prose with a call in it is still not a class
    const prose = extractClassStrings('<p className="flex">{`kb() and clsx(a) run-(time)`}</p>');
    expect(prose).not.toContain('kb()');
    expect(prose).not.toContain('clsx(a)');
    expect(prose).not.toContain('run-(time)');
  });

  it('extracts from a className expression block with a ternary', () => {
    const code = `<div className={isActive ? 'bg-blue-6' : 'bg-gray-9'} />`;
    expect(extractClassStrings(code)).toEqual(expect.arrayContaining(['bg-blue-6', 'bg-gray-9']));
  });

  it('extracts static text and interpolated branches from a template literal', () => {
    const code = '<div className={`p-4 ${isActive ? "bg-blue-6" : "bg-gray-9"}`} />';
    const found = extractClassStrings(code);
    expect(found).toEqual(expect.arrayContaining(['p-4', 'bg-blue-6', 'bg-gray-9']));
  });

  it('extracts from a clsx() call', () => {
    const code = `clsx('bg-blue-6', isActive && 'p-4', { 'gap-4': hasGap })`;
    expect(extractClassStrings(code)).toEqual(expect.arrayContaining(['bg-blue-6', 'p-4', 'gap-4']));
  });

  it('skips strings that are compared, not classes', () => {
    // 'diff', 'add' and 'code' are compared values, not classes.
    const code = [
      "clsx('px-5', lang === 'diff' && tokens[0]?.type === 'add' && 'bg-green-6/10', tone !== \"code\" ? 'text-muted' : 'text-ink')",
      "<p className={x == 'a' ? 'flex' : 'grid'} />",
      "clsx({ 'font-bold': active })",
    ].join('\n');
    const tokens = extractClassStrings(code);
    expect(tokens).toEqual(expect.arrayContaining(['px-5', 'bg-green-6/10', 'text-muted', 'text-ink', 'flex', 'grid', 'font-bold']));
    for (const compared of ['diff', 'add', 'code', 'a']) expect(tokens).not.toContain(compared);
  });

  it('extracts from a standalone kb() call assigned to a variable', () => {
    const code = `const styles = kb('bg-blue-6 rounded-lg');`;
    expect(extractClassStrings(code)).toEqual(expect.arrayContaining(['bg-blue-6', 'rounded-lg']));
  });

  it('does not truncate a double-quoted attribute containing an apostrophe', () => {
    const code = `<div className="bg-[url('a.png')] p-4" />`;
    // The whole value is one token here since it contains no whitespace outside the url(); just
    // confirm it isn't split/truncated at the embedded single quote.
    const found = extractClassStrings(code);
    expect(found.some((t) => t.includes('a.png'))).toBe(true);
  });

  it('handles nested braces inside a className expression block', () => {
    const code = `<div className={cond ? styles.active : 'bg-blue-6'} />`;
    expect(extractClassStrings(code)).toEqual(expect.arrayContaining(['bg-blue-6']));
  });

  it('does not tokenize a backtick span inside a line comment', () => {
    const code = "// try `flex items-center` for centering\nfunction add(a, b) { return a + b; }";
    expect(extractClassStrings(code)).toEqual([]);
  });

  it('does not treat "//" inside a real string as a comment start', () => {
    const code = `<a className="p-4" href="https://example.com">link</a>`;
    expect(extractClassStrings(code)).toEqual(expect.arrayContaining(['p-4']));
  });

  it('does not match "kb(" or "cn(" as a tail-substring of a longer identifier', () => {
    const code = `const arkb=(x) => x; const reactCn=(x) => x; arkb('bg-blue-6'); reactCn('p-4');`;
    expect(extractClassStrings(code)).toEqual([]);
  });

  it('does not hang or blow the stack on a huge never-closing className expression block', () => {
    const code = `<div className={${'{'.repeat(200_000)}`;
    expect(() => extractClassStrings(code)).not.toThrow();
    expect(extractClassStrings(code)).toEqual([]);
  });

  it('does not hang or blow the stack on a huge never-closing composer call', () => {
    const code = `cn(${'('.repeat(200_000)}`;
    expect(() => extractClassStrings(code)).not.toThrow();
    expect(extractClassStrings(code)).toEqual([]);
  });

  it('does not extract a literal "kb()" substring living inside a real className attribute', () => {
    // A real class never has a bare parenthesis; arbitrary values keep theirs in brackets.
    const code = `<div className="flex kb() items-center" />`;
    const found = extractClassStrings(code);
    expect(found).toEqual(expect.arrayContaining(['flex', 'items-center']));
    expect(found).not.toContain('kb()');
  });

  it('still extracts a real arbitrary value whose OWN parens are inside its OWN brackets', () => {
    const code = `<div className="w-[calc(50%-1rem)] bg-[rgb(255,0,0)]" />`;
    expect(extractClassStrings(code)).toEqual(
      expect.arrayContaining(['w-[calc(50%-1rem)]', 'bg-[rgb(255,0,0)]']),
    );
  });

  it('does not tokenize a template-literal JSX expression child as candidate classes', () => {
    // A template literal that's a JSX child (`<h2>{`…`}</h2>`) is text, not classes.
    const code = 'export function Demo() { return <h2>{`kb() — runtime-assembled class strings`}</h2>; }';
    expect(extractClassStrings(code)).toEqual([]);
  });

  it('still tokenizes a template literal assigned to a variable (the case rule 4 exists for)', () => {
    const code = "const styles = `bg-blue-6 rounded-lg`; el.className = styles;";
    expect(extractClassStrings(code)).toEqual(expect.arrayContaining(['bg-blue-6', 'rounded-lg']));
  });
});

// What the scanner takes for a string, a comment or a regex (lexer.ts).
describe('where strings, comments and regexes end', () => {
  const checked = (code: string) => [...extractClassCandidates(code).checked];

  it('a quote in a regex opens no string, so the comment after it is still a comment', () => {
    const code = ['const re = /(["\'`])x/g;', '/** classes written as one className="p-9 …" value */', 'const el = <b className="p-1" />;'].join('\n');
    expect(checked(code)).toEqual(['p-1']);
    expect(checked('return /["]/.test(s); // className="p-9"\n<b className="p-1" />')).toEqual(['p-1']);
  });

  it('"//" and "/*" in a regex start no comment', () => {
    expect(checked('const re = /https?:\\/\\//; const el = <b className="p-1" />;')).toEqual(['p-1']);
    expect(checked('const re = /[/*]/; const el = <b className="p-1" />;')).toEqual(['p-1']);
  });

  it('a division or a closing tag is no regex', () => {
    expect(checked('const a = b / c; /* className="p-9" */ const d = (e) / f; const el = <b className="p-1" />;')).toEqual(['p-1']);
    expect(checked('<div></div>\n{/* className="p-9" */}\n<br />\n<img alt={x} /> // className="p-9"\n<b className="p-1" />')).toEqual(['p-1']);
  });

  it('an apostrophe in JSX text opens no string', () => {
    expect(checked('<p>Don\'t</p>\n{/* className="p-9" */}\n<b className="p-1" />')).toEqual(['p-1']);
  });

  it('an address in JSX text starts no comment', () => {
    expect(checked('<p>See https://kbach.example <b className="p-1">x</b></p>')).toEqual(['p-1']);
  });

  it('reads a className or kb value written over several lines', () => {
    expect(checked('<div className="flex\n    p-1\n  " />')).toEqual(['flex', 'p-1']);
    expect(checked("<div kb='flex\r\n  p-1' />")).toEqual(['flex', 'p-1']);
  });

  it('does not take code for such a value', () => {
    const code = ["if (line.startsWith('className=\"')) {", '  return start;', '}', 'const el = <b className="p-1" />;'].join('\n');
    expect(checked(code)).toEqual(['p-1']);
  });

  it('a lone backtick in a regex or a string does not turn later templates inside out', () => {
    const found = extractClassStrings("const a = /`/; const b = '`' + \"`\";\nconst LIST = `p-1 flex`; const other = 1; const MORE = `p-2`;");
    expect(found).toEqual(['p-1', 'flex', 'p-2']);
  });

  it('never takes text without a letter or a digit for a class', () => {
    expect(checked('<b className="… · — + p-1 -mt-2" />')).toEqual(['p-1', '-mt-2']);
  });

  it('stays quick on a large file with nothing closed', () => {
    const start = Date.now();
    extractClassStrings('className="\n'.repeat(3000));
    extractClassStrings("= '\n".repeat(20000));
    extractClassStrings('= /a '.repeat(20000));
    expect(Date.now() - start).toBeLessThan(3000);
  });
});

describe('scanUsedTags', () => {
  it('collects lowercase intrinsic tag names from JSX', () => {
    const code = `<div><a href="/">link</a><button>go</button></div>`;
    expect(scanUsedTags(code)).toEqual(new Set(['div', 'a', 'button']));
  });

  it('ignores a tag mentioned only inside a comment', () => {
    const code = '// <video src="x.mp4" />\nfunction add(a, b) { return a + b; }';
    expect(scanUsedTags(code).size).toBe(0);
  });
});

describe('isScannedSourceFile', () => {
  const root = join(tmpdir(), 'project');
  const at = (...parts: string[]) => join(root, ...parts);
  it('a source file under an included folder', () => {
    expect(isScannedSourceFile(root, ['src', 'app'], at('app', 'routes', 'home.tsx'))).toBe(true);
    expect(isScannedSourceFile(root, ['src'], at('src', 'a.js').replace(/\\/g, '/'))).toBe(true);
    expect(isScannedSourceFile(root, ['.'], at('main.ts'))).toBe(true);
  });
  it('not a build output, a dependency, a dot folder, another folder or another kind of file', () => {
    expect(isScannedSourceFile(root, ['src', 'app'], at('build', 'client', 'assets', 'three-x.js'))).toBe(false);
    expect(isScannedSourceFile(root, ['.'], at('build', 'client', 'assets', 'three-x.js'))).toBe(false);
    expect(isScannedSourceFile(root, ['.'], at('node_modules', '.vite', 'deps', 'three.js'))).toBe(false);
    expect(isScannedSourceFile(root, ['src'], at('src', 'dist', 'a.js'))).toBe(false);
    expect(isScannedSourceFile(root, ['src'], at('src', '.cache', 'a.ts'))).toBe(false);
    expect(isScannedSourceFile(root, ['src'], at('scripts', 'a.ts'))).toBe(false);
    expect(isScannedSourceFile(root, ['src'], at('src', 'a.css'))).toBe(false);
  });
});
