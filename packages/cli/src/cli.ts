import { resolve } from 'node:path';
import { statSync } from 'node:fs';
import * as p from '@clack/prompts';
import { parseArgs, type Command } from './args';
import { helpText } from './help';
import { runInit } from './init';
import { runDoctor } from './doctor';
import { aiRulesStep } from './init/steps';
import { installedVersion } from './installed';
import { isInteractive } from './isInteractive';
import { Changes, cancelAndExit } from './ui';
import { gray, kbachTag, red } from './style';
import { VERSION } from './version';

/** No command, in a terminal: ask what to do. Kbach not installed yet: setting it up comes first. */
async function pickCommand(cwd: string): Promise<Command> {
  const installed = installedVersion(cwd, '@kbach/react') ?? installedVersion(cwd, '@kbach/react-native');
  const picked = await p.select({
    message: `${kbachTag()} ${gray(VERSION)}  What do you want to do?`,
    options: [
      { value: 'init' as const, label: 'Set Kbach up in this project', hint: 'init' },
      { value: 'doctor' as const, label: 'Check the setup', hint: 'doctor' },
      { value: 'ai' as const, label: 'Add the rules for AI assistants', hint: 'ai' },
      { value: 'help' as const, label: 'Show every command and option', hint: 'help' },
    ],
    initialValue: installed ? ('doctor' as const) : ('init' as const),
  });
  if (p.isCancel(picked)) cancelAndExit();
  return picked;
}

function fail(messages: string[]): void {
  for (const m of messages) console.error(`${kbachTag()} ${red(m)}`);
  console.error(gray('Run npx @kbach/cli --help to see the commands and options.'));
  process.exitCode = 2;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));

  if (args.version) {
    console.log(VERSION);
    return;
  }
  if (args.errors.length) return fail(args.errors);
  if (args.help || args.command === 'help') {
    console.log(helpText(args.helpFor));
    return;
  }

  const cwd = args.cwd ? resolve(process.cwd(), args.cwd) : process.cwd();
  let isFolder = false;
  try {
    isFolder = statSync(cwd).isDirectory();
  } catch {
    // missing: said below
  }
  if (!isFolder) return fail([`There's no folder ${args.cwd ?? cwd}.`]);

  let command: Command | null = args.command;
  if (!command) {
    if (!isInteractive()) {
      console.log(helpText(null));
      return;
    }
    command = await pickCommand(cwd);
    if (command === 'help') {
      console.log(helpText(null));
      return;
    }
  }

  if (command === 'init') {
    await runInit({ dryRun: args.dryRun, yes: args.yes, pm: args.pm, cwd });
  } else if (command === 'doctor') {
    process.exitCode = await runDoctor({ cwd, json: args.json, folder: args.cwd });
  } else if (command === 'ai') {
    p.intro(`${kbachTag()} ai ${gray(VERSION)}`);
    const changes = new Changes(cwd, args.dryRun);
    aiRulesStep({ root: cwd, dryRun: args.dryRun, changes }, true);
    p.outro(args.dryRun ? 'Dry run: nothing was written.' : 'AI assistants that read these files now know Kbach’s rules.');
  }
}

main().catch((err) => {
  console.error(`${kbachTag()} ${red('Something went wrong:')}`, err instanceof Error ? err.message : err);
  console.error(gray('Please report it, with the command you ran: https://github.com/semsakadanupol/kbach/issues'));
  process.exitCode = 1;
});
