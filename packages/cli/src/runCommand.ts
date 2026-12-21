import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process';

/**
 * spawn() that works for npm and other .cmd shims on Windows, which need a shell. The shell gets
 * one string, not separate args, so Node doesn't warn. Only for fixed names: nothing is quoted.
 */
export function spawnTool(cmd: string, args: string[], options: SpawnOptions): ChildProcess {
  return process.platform === 'win32'
    ? spawn([cmd, ...args].join(' '), { ...options, shell: true })
    : spawn(cmd, args, options);
}
