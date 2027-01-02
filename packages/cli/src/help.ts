import type { Command } from './args';
import { RUN, VERSION, npmTag } from './version';
import { bold, gray, green } from './style';

/** A title, and under it rows in two columns. A row with an empty right side is just its left one. */
function section(title: string, rows: [string, string][]): string {
  const width = Math.max(...rows.map(([left]) => left.length)) + 3;
  const lines = rows.map(([left, right]) => (right ? `  ${green(left.padEnd(width))}${right}` : `  ${green(left)}`));
  return [bold(title), ...lines].join('\n');
}

const OPTIONS: [string, string][] = [
  ['--cwd <folder>', 'Work in another folder. A folder after the command does the same'],
  ['--pm <name>', 'npm, pnpm, yarn or bun. Otherwise taken from the lockfile'],
  ['--dry-run', 'Show what would change, and write nothing'],
  ['-y, --yes', 'Take the default answer to every question'],
  ['-h, --help', 'Show help'],
  ['-v, --version', 'Show the version'],
];

const PAGES: Record<Exclude<Command, 'help'>, string> = {
  init: [
    `${bold('kbach init')} [folder] [options]`,
    '',
    'Sets Kbach up in a Vite, Next.js or Expo project: installs the package,',
    'then edits the config files. It shows the plan first and asks its questions before',
    'it writes anything. Running it again changes nothing.',
    '',
    section('It changes', [
      ['Vite', 'kbach() in vite.config, and the kbach.css import in the entry file'],
      ['Next.js', 'the PostCSS plugin, and two markers in globals.css'],
      ['Expo', 'the babel plugin in babel.config.js'],
    ]),
    '',
    section('Options', OPTIONS.filter(([o]) => o !== '-v, --version')),
    '',
    section('Examples', [
      [`${RUN} init`, ''],
      [`${RUN} init apps/web --pm pnpm`, ''],
      [`${RUN} init --dry-run`, ''],
    ]),
  ].join('\n'),
  doctor: [
    `${bold('kbach doctor')} [folder] [--json]`,
    '',
    'Checks the setup and changes nothing. Exits with 1 when a check fails, so it works in CI.',
    '',
    section('Options', [
      ['--json', 'Print the results as JSON'],
      ['--cwd <folder>', 'Check another folder'],
    ]),
  ].join('\n'),
  ai: [
    `${bold('kbach ai')} [folder] [--dry-run]`,
    '',
    "Writes Kbach's rules for AI assistants into AGENTS.md (created if missing), and into",
    'CLAUDE.md, GEMINI.md and .github/copilot-instructions.md where they exist. They stop',
    "assistants writing Tailwind classes Kbach doesn't have. Running it again updates them.",
  ].join('\n'),
};

/** The general help, or one command's. */
export function helpText(command: Command | null): string {
  if (command && command !== 'help') return PAGES[command];
  return [
    `${bold('Kbach CLI')} ${gray(VERSION)}`,
    '',
    `${bold('Usage')}  ${RUN} <command> [folder] [options]`,
    '',
    section('Commands', [
      ['init', 'Set Kbach up in this project'],
      ['doctor', 'Check the setup, changing nothing'],
      ['ai', "Add Kbach's rules for AI assistants"],
      ['help <command>', 'Explain one command'],
    ]),
    '',
    section('Options', [...OPTIONS.slice(0, 4), ['--json', 'doctor: print the results as JSON'], ...OPTIONS.slice(4)]),
    '',
    section('Examples', [
      [`${RUN} init`, 'Set up the project in this folder'],
      [`${RUN} init apps/web`, 'Set up one app of a monorepo'],
      [`${RUN} doctor --json`, 'Check the setup in CI'],
    ]),
    '',
    gray(`Installed with npm i -g kbach-cli${npmTag(VERSION)}, the command is just kbach.`),
  ].join('\n');
}
