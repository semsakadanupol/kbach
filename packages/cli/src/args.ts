import type { PackageManager } from './pm';

export const COMMANDS = ['init', 'doctor', 'ai', 'help'] as const;
export type Command = (typeof COMMANDS)[number];

export const PACKAGE_MANAGERS: PackageManager[] = ['npm', 'pnpm', 'yarn', 'bun'];

export interface ParsedArgs {
  /** null when none was given. */
  command: Command | null;
  /** `help init` or `init --help`: the command to explain. */
  helpFor: Command | null;
  help: boolean;
  version: boolean;
  dryRun: boolean;
  yes: boolean;
  json: boolean;
  pm: PackageManager | null;
  /** As written: `--cwd <folder>`, or a folder after the command. The caller resolves it. */
  cwd: string | null;
  /** Each a whole sentence, with a suggestion where one fits. */
  errors: string[];
}

const BOOLEAN_FLAGS: Record<string, 'help' | 'version' | 'dryRun' | 'yes' | 'json'> = {
  '-h': 'help',
  '--help': 'help',
  '-v': 'version',
  '--version': 'version',
  '--dry-run': 'dryRun',
  '-y': 'yes',
  '--yes': 'yes',
  '--json': 'json',
};
const VALUE_FLAGS = ['--pm', '--cwd'];
const ALL_FLAGS = [...Object.keys(BOOLEAN_FLAGS), ...VALUE_FLAGS];

/** The number of single-character edits between two words. */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const next = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = row[j]!;
      row[j] = next;
    }
  }
  return row[b.length]!;
}

/** The closest of `options` to `word`, if it's a likely typo (at most 2 edits away). */
export function closest(word: string, options: readonly string[]): string | null {
  let best: string | null = null;
  let bestDistance = 3;
  for (const option of options) {
    const d = distance(word.toLowerCase(), option);
    if (d < bestDistance) {
      best = option;
      bestDistance = d;
    }
  }
  return best;
}

const didYouMean = (word: string, options: readonly string[]) => {
  const guess = closest(word, options);
  return guess ? ` Did you mean ${guess}?` : '';
};

/** `--pm=pnpm` as `['--pm', 'pnpm']`. An option without `=` has no value here: it's the next word. */
function splitInlineValue(arg: string): [name: string, value: string | undefined] {
  const equals = arg.startsWith('--') ? arg.indexOf('=') : -1;
  return equals === -1 ? [arg, undefined] : [arg.slice(0, equals), arg.slice(equals + 1)];
}

export function parseArgs(argv: string[]): ParsedArgs {
  const out: ParsedArgs = {
    command: null,
    helpFor: null,
    help: false,
    version: false,
    dryRun: false,
    yes: false,
    json: false,
    pm: null,
    cwd: null,
    errors: [],
  };
  const positionals: string[] = [];

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg in BOOLEAN_FLAGS) {
      out[BOOLEAN_FLAGS[arg]!] = true;
      continue;
    }
    const [name, inline] = splitInlineValue(arg);
    if (VALUE_FLAGS.includes(name)) {
      const value = inline ?? argv[++i];
      if (!value || value.startsWith('-')) {
        out.errors.push(`${name} needs a value: ${name === '--pm' ? '--pm pnpm' : '--cwd apps/web'}.`);
        if (value?.startsWith('-')) i--;
        continue;
      }
      if (name === '--cwd') {
        out.cwd = value;
      } else if (PACKAGE_MANAGERS.includes(value as PackageManager)) {
        out.pm = value as PackageManager;
      } else {
        const known = PACKAGE_MANAGERS.join(', ');
        const hint = didYouMean(value, PACKAGE_MANAGERS);
        out.errors.push(`--pm ${value} isn't a package manager Kbach knows: use ${known}.${hint}`);
      }
      continue;
    }
    if (arg.startsWith('-')) {
      out.errors.push(`Unknown option ${arg}.${didYouMean(arg, ALL_FLAGS)}`);
      continue;
    }
    positionals.push(arg);
  }

  const [first, ...rest] = positionals;
  if (first !== undefined) {
    if ((COMMANDS as readonly string[]).includes(first)) out.command = first as Command;
    else out.errors.push(`Unknown command ${first}.${didYouMean(first, COMMANDS.filter((c) => c !== 'help'))}`);
  }

  if (out.command === 'help') {
    const topic = rest.shift();
    if (topic !== undefined) {
      if ((COMMANDS as readonly string[]).includes(topic)) out.helpFor = topic as Command;
      else out.errors.push(`There's no command ${topic}.${didYouMean(topic, COMMANDS)}`);
    }
  } else if (out.help && out.command) {
    out.helpFor = out.command;
  }

  // `init apps/web` is `init --cwd apps/web`
  if (rest.length > 0 && out.command && out.command !== 'help') {
    if (out.cwd !== null || rest.length > 1) {
      const folders = [out.cwd, ...rest].filter(Boolean).join(', ');
      out.errors.push(`${out.command} takes one folder; got ${folders}.`);
    } else {
      out.cwd = rest[0]!;
    }
  }

  return out;
}
