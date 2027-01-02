import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { spawnTool } from './runCommand';
import { VERSION, npmTag } from './version';

export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';

const LOCKFILES: Record<PackageManager, string> = {
  pnpm: 'pnpm-lock.yaml',
  yarn: 'yarn.lock',
  bun: 'bun.lock',
  npm: 'package-lock.json',
};

function lockfileAt(dir: string): PackageManager | null {
  if (existsSync(join(dir, 'bun.lockb')) || existsSync(join(dir, LOCKFILES.bun))) return 'bun';
  if (existsSync(join(dir, LOCKFILES.pnpm))) return 'pnpm';
  if (existsSync(join(dir, LOCKFILES.yarn))) return 'yarn';
  if (existsSync(join(dir, LOCKFILES.npm))) return 'npm';
  return null;
}

/**
 * The package manager whose lockfile is in `root` or a folder above it (a monorepo keeps it at the
 * root). npm when there's none.
 */
export function detectPackageManager(root: string): PackageManager {
  let dir = root;
  for (;;) {
    const found = lockfileAt(dir);
    if (found) return found;
    const parent = dirname(dir);
    if (parent === dir) return 'npm';
    dir = parent;
  }
}

const INSTALL_ARGS: Record<PackageManager, string[]> = {
  npm: ['install'],
  pnpm: ['add'],
  yarn: ['add'],
  bun: ['add'],
};

const DEV_FLAG: Record<PackageManager, string> = {
  npm: '--save-dev',
  pnpm: '-D',
  yarn: '-D',
  bun: '-d',
};

function runInstall(pm: PackageManager, args: string[], root: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawnTool(pm, args, { cwd: root, stdio: 'pipe' });
    let stderr = '';
    child.stderr?.on('data', (d) => { stderr += d.toString(); });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${pm} ${args.join(' ')} exited with code ${code}${stderr ? `\n${stderr}` : ''}`));
    });
  });
}

/** `pkg` as npm should get it: one of Kbach's own with the CLI's tag, so a beta CLI installs betas. */
export function packageSpec(pkg: string, version = VERSION): string {
  return pkg.startsWith('kbach-') ? pkg + npmTag(version) : pkg;
}

/** The command a person would type to add `pkg`: "pnpm add kbach-react". */
export function installCommand(pm: PackageManager, pkg: string, dev = false): string {
  return [pm, ...INSTALL_ARGS[pm], packageSpec(pkg), ...(dev ? [DEV_FLAG[pm]] : [])].join(' ');
}

/** Shells out to `<pm> install <pkg>`, streaming output. Rejects on a non-zero exit code. */
export function installPackage(pm: PackageManager, pkg: string, root: string): Promise<void> {
  return runInstall(pm, [...INSTALL_ARGS[pm], packageSpec(pkg)], root);
}

/** Same as `installPackage`, but as a devDependency — see each PM's own dev flag in `DEV_FLAG`. */
export function installDevPackage(pm: PackageManager, pkg: string, root: string): Promise<void> {
  return runInstall(pm, [...INSTALL_ARGS[pm], packageSpec(pkg), DEV_FLAG[pm]], root);
}

/** How to run a package.json script: "npm run dev", "pnpm dev". */
export function runScriptCommand(pm: PackageManager, script: string): string {
  return pm === 'npm' || pm === 'bun' ? `${pm} run ${script}` : `${pm} ${script}`;
}
