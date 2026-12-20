import { describe, it, expect } from 'vitest';
import { closest, parseArgs } from './args';

describe('parseArgs', () => {
  it('reads a command, its flags and --pm in both spellings', () => {
    const a = parseArgs(['init', '--dry-run', '-y', '--pm', 'pnpm']);
    expect(a).toMatchObject({ command: 'init', dryRun: true, yes: true, pm: 'pnpm', errors: [] });
    expect(parseArgs(['doctor', '--pm=bun', '--json'])).toMatchObject({ command: 'doctor', pm: 'bun', json: true });
  });

  it('takes a folder after the command as the project', () => {
    expect(parseArgs(['init', 'apps/web']).cwd).toBe('apps/web');
    expect(parseArgs(['doctor', '--cwd', 'apps/web']).cwd).toBe('apps/web');
    expect(parseArgs(['init', 'a', 'b']).errors).toHaveLength(1);
  });

  it('suggests the command or option a typo was meant to be', () => {
    expect(parseArgs(['int']).errors[0]).toContain('Did you mean init?');
    expect(parseArgs(['doctr']).errors[0]).toContain('Did you mean doctor?');
    expect(parseArgs(['init', '--dryrun']).errors[0]).toContain('Did you mean --dry-run?');
    expect(parseArgs(['init', '--pm', 'pnmp']).errors[0]).toContain('Did you mean pnpm?');
  });

  it('says when a value flag has no value', () => {
    const a = parseArgs(['init', '--pm', '--yes']);
    expect(a.errors[0]).toContain('--pm needs a value');
    expect(a.yes).toBe(true);
  });

  it('finds the command help asks about', () => {
    expect(parseArgs(['help', 'doctor'])).toMatchObject({ command: 'help', helpFor: 'doctor' });
    expect(parseArgs(['init', '--help'])).toMatchObject({ help: true, helpFor: 'init' });
    expect(parseArgs(['-h'])).toMatchObject({ help: true, helpFor: null, command: null });
  });
});

describe('closest', () => {
  it('only guesses within two edits', () => {
    expect(closest('INIT', ['init', 'doctor'])).toBe('init');
    expect(closest('deploy', ['init', 'doctor'])).toBeNull();
  });
});
