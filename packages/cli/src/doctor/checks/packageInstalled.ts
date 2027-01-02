import { readFileSync } from 'node:fs';
import { PLACEHOLDER, findInstalledPackageJson } from '../../installed';
import { installCommand, type PackageManager } from '../../pm';
import type { DoctorCheckResult } from '../types';

/** Reads the installed version, not the range package.json asks for. */
export function checkPackageInstalled(
  root: string,
  pkg: 'kbach-react' | 'kbach-react-native',
  pm: PackageManager = 'npm',
): DoctorCheckResult {
  const label = `${pkg} installed`;
  const pkgJsonPath = findInstalledPackageJson(root, pkg);
  if (!pkgJsonPath) return { label, status: 'fail', fix: installCommand(pm, pkg) };
  try {
    const { version } = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'));
    if (version === PLACEHOLDER) return { label, status: 'fail', fix: `${version} is an empty placeholder. Run: ${installCommand(pm, pkg)}` };
    return { label, status: 'pass', detail: String(version) };
  } catch {
    return { label, status: 'fail', fix: `${pkgJsonPath} isn't valid JSON. Reinstall: ${installCommand(pm, pkg)}` };
  }
}
