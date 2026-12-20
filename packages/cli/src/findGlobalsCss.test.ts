import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findGlobalsCssFile } from './findGlobalsCss';

describe('findGlobalsCssFile', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kbach-cli-globals-css-test-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('returns null when none of the candidate paths exist', () => {
    expect(findGlobalsCssFile(dir)).toBeNull();
  });

  it('finds app/globals.css (App Router)', () => {
    mkdirSync(join(dir, 'app'), { recursive: true });
    const path = join(dir, 'app/globals.css');
    writeFileSync(path, '');
    expect(findGlobalsCssFile(dir)).toBe(path);
  });

  it('finds styles/globals.css (Pages Router)', () => {
    mkdirSync(join(dir, 'styles'), { recursive: true });
    const path = join(dir, 'styles/globals.css');
    writeFileSync(path, '');
    expect(findGlobalsCssFile(dir)).toBe(path);
  });
});
