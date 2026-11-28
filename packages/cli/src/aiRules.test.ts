import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { AI_RULES, aiRulesSection, upsertAiRules, writeAiRules } from './aiRules';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kbach-ai-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('the rules', () => {
  it('state the shade conversion and the CDN script order', () => {
    expect(AI_RULES).toContain('50→1 100→2 200→3 300→4 400→5 500→6 600→7 700→8 800→9 900→10 950→11');
    expect(AI_RULES).toContain('BEFORE');
    expect(AI_RULES).toContain('@kbach/react-native/babel-plugin');
  });

  it('name the Kbach-only syntax AIs never saw: variant groups and compose (2026-11-29)', () => {
    expect(AI_RULES).toContain('hover:(bg-blue-7 shadow-lg)');
    expect(AI_RULES).toContain('compose');
  });
});

describe('upsertAiRules', () => {
  it('creates AGENTS.md when the project has none', () => {
    const file = join(dir, 'AGENTS.md');
    expect(upsertAiRules(file, true, false)).toBe('created');
    expect(readFileSync(file, 'utf-8')).toContain(aiRulesSection());
  });

  it("doesn't create a tool-specific file the project doesn't have", () => {
    expect(upsertAiRules(join(dir, 'CLAUDE.md'), false, false)).toBe('skipped-missing');
    expect(existsSync(join(dir, 'CLAUDE.md'))).toBe(false);
  });

  it('appends to an existing file and keeps everything already in it', () => {
    const file = join(dir, 'CLAUDE.md');
    writeFileSync(file, '# My project\n\nUse pnpm.\n');
    expect(upsertAiRules(file, false, false)).toBe('added');
    const text = readFileSync(file, 'utf-8');
    expect(text.startsWith('# My project\n\nUse pnpm.\n\n<!-- kbach:ai-rules:start -->')).toBe(true);
  });

  it('replaces an older section in place, leaving the text around it', () => {
    const file = join(dir, 'AGENTS.md');
    writeFileSync(file, 'Before.\n\n<!-- kbach:ai-rules:start -->\nold rules\n<!-- kbach:ai-rules:end -->\n\nAfter.\n');
    expect(upsertAiRules(file, true, false)).toBe('updated');
    const text = readFileSync(file, 'utf-8');
    expect(text).not.toContain('old rules');
    expect(text.startsWith('Before.\n\n<!-- kbach:ai-rules:start -->')).toBe(true);
    expect(text.endsWith('<!-- kbach:ai-rules:end -->\n\nAfter.\n')).toBe(true);
  });

  it('does nothing when the section is already current (re-running is safe)', () => {
    const file = join(dir, 'AGENTS.md');
    upsertAiRules(file, true, false);
    const first = readFileSync(file, 'utf-8');
    expect(upsertAiRules(file, true, false)).toBe('up-to-date');
    expect(readFileSync(file, 'utf-8')).toBe(first);
  });

  it('keeps Windows line endings in a CRLF file', () => {
    const file = join(dir, 'GEMINI.md');
    writeFileSync(file, '# Notes\r\n');
    upsertAiRules(file, false, false);
    const text = readFileSync(file, 'utf-8');
    expect(text.replace(/\r\n/g, '')).not.toContain('\n');
    expect(upsertAiRules(file, false, false)).toBe('up-to-date');
  });

  it('writes nothing in a dry run', () => {
    expect(upsertAiRules(join(dir, 'AGENTS.md'), true, true)).toBe('created');
    expect(existsSync(join(dir, 'AGENTS.md'))).toBe(false);
  });
});

describe('writeAiRules', () => {
  it('writes AGENTS.md and updates only the instruction files that exist', () => {
    mkdirSync(join(dir, '.github'));
    writeFileSync(join(dir, '.github', 'copilot-instructions.md'), 'Be brief.\n');
    const results = Object.fromEntries(writeAiRules(dir, false).map((r) => [r.path, r.result]));
    expect(results).toEqual({
      'AGENTS.md': 'created',
      'CLAUDE.md': 'skipped-missing',
      'GEMINI.md': 'skipped-missing',
      '.github/copilot-instructions.md': 'added',
    });
  });
});
