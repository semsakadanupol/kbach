import { relative, sep } from 'node:path';
import * as p from '@clack/prompts';
import { gray } from './style';

/** `file` as the reader knows it: relative to the project, with forward slashes. */
export function rel(root: string, file: string): string {
  return relative(root, file).split(sep).join('/') || '.';
}

let written = false;

/** Something on disk changed (a file, or an install), so a cancel can no longer say "nothing". */
export function markWritten(): void {
  written = true;
}

/** Ctrl+C at a question. Everything that writes comes after the questions, so usually nothing did. */
export function cancelAndExit(): never {
  p.cancel(written ? 'Cancelled.' : 'Cancelled. Nothing was changed.');
  process.exit(1);
}

type Kind = 'created' | 'updated' | 'kept' | 'manual';

/** What `init` did to each file, said as it happens and counted for the summary. */
export class Changes {
  private kinds: Kind[] = [];

  constructor(
    private root: string,
    private dryRun: boolean,
  ) {}

  created(file: string, what?: string): void {
    this.kinds.push('created');
    this.sayWritten(this.dryRun ? 'Would create' : 'Created', file, what);
  }

  updated(file: string, what?: string): void {
    this.kinds.push('updated');
    this.sayWritten(this.dryRun ? 'Would update' : 'Updated', file, what);
  }

  private sayWritten(verb: string, file: string, what?: string): void {
    if (!this.dryRun) markWritten();
    const note = what ? gray(`  ${what}`) : '';
    p.log.success(`${verb} ${rel(this.root, file)}${note}`);
  }

  kept(file: string, why = 'already set up'): void {
    this.kinds.push('kept');
    p.log.step(`${rel(this.root, file)} ${gray(why)}`);
  }

  /** A step left to the reader, with the code to paste. */
  manual(message: string, snippet: string): void {
    this.kinds.push('manual');
    p.log.warn(message);
    p.log.message(snippet);
  }

  get manualSteps(): number {
    return this.kinds.filter((k) => k === 'manual').length;
  }

  /** "2 files updated, 1 created", or that nothing needed changing. */
  summary(): string {
    const count = (kind: Kind) => this.kinds.filter((k) => k === kind).length;
    const files = (n: number) => `${n} file${n === 1 ? '' : 's'}`;
    const updated = count('updated');
    const created = count('created');
    if (!updated && !created) return 'Everything was already set up.';

    const parts: string[] = [];
    if (updated) parts.push(`${files(updated)} ${this.dryRun ? 'to update' : 'updated'}`);
    // ("2 files updated, 1 created": the word "files" is said once)
    if (created) parts.push(`${updated ? created : files(created)} ${this.dryRun ? 'to create' : 'created'}`);
    return parts.join(', ') + '.';
  }
}

/** A spinner in a terminal. In a log, where a spinner redraws line after line, one line each. */
export function progress(): { start(message: string): void; stop(message: string): void } {
  if (process.stdout.isTTY) return p.spinner();
  return { start: (message) => p.log.step(`${message}...`), stop: (message) => p.log.success(message) };
}

/** "4.2s" or "380ms". */
export function elapsed(since: number): string {
  const ms = Date.now() - since;
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}
