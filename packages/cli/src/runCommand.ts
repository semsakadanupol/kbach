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

/**
 * Runs a command with its output shown as it comes (for Gradle and Metro), and rejects on a
 * non-zero exit.
 */
export function runCommand(cmd: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawnTool(cmd, args, { cwd, stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} ${args.join(' ')} exited with code ${code}`));
    });
  });
}
