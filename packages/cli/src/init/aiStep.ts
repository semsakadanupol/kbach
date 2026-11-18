import * as p from '@clack/prompts';
import { writeAiRules, type AiFileResult } from '../aiRules';
import { confirmOrDefault } from '../confirmPrompt';

const SAID: Record<Exclude<AiFileResult, 'skipped-missing'>, [string, string]> = {
  created: ['Created', 'would create'],
  added: ['Added Kbach rules to', 'would add Kbach rules to'],
  updated: ['Updated the Kbach rules in', 'would update the Kbach rules in'],
  'up-to-date': ['Kbach rules already current in', 'Kbach rules already current in'],
};

/**
 * Writes Kbach's rules for AI assistants into the project's instruction
 * files (aiRules.ts) and says what changed. `ask` is false for the `ai`
 * command, which exists only to do this.
 */
export async function runAiRulesStep(opts: { root: string; dryRun: boolean; yes: boolean; ask: boolean }): Promise<void> {
  if (opts.ask) {
    const wanted = await confirmOrDefault(
      'Add Kbach rules for AI assistants (AGENTS.md)? They stop Copilot, Claude, Gemini and others writing Tailwind classes Kbach doesn’t have.',
      true,
      opts.yes,
    );
    if (!wanted) {
      p.log.step('Skipped the AI rules. Add them any time with: npx @kbach/cli ai');
      return;
    }
  }
  const results = writeAiRules(opts.root, opts.dryRun);
  for (const { path, result } of results) {
    if (result === 'skipped-missing') continue;
    const [done, would] = SAID[result];
    const line = `${opts.dryRun && result !== 'up-to-date' ? '(dry run) ' + would : done} ${path}`;
    if (result === 'up-to-date') p.log.step(line);
    else p.log.success(line);
  }
  if (results.find((r) => r.path === 'CLAUDE.md')?.result === 'skipped-missing') {
    p.log.info('Claude Code reads CLAUDE.md, not AGENTS.md. If you use it, create a CLAUDE.md containing the line @AGENTS.md');
  }
}
