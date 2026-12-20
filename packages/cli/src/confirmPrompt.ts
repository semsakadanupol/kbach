import * as p from '@clack/prompts';
import { isInteractive } from './isInteractive';
import { cancelAndExit } from './ui';

/**
 * A yes/no question. With `-y`, or no terminal to ask in, it answers `defaultValue` without asking
 * (see isInteractive.ts).
 */
export async function confirmOrDefault(message: string, defaultValue: boolean, yes: boolean): Promise<boolean> {
  if (yes || !isInteractive()) return defaultValue;
  const result = await p.confirm({ message, initialValue: defaultValue });
  if (p.isCancel(result)) cancelAndExit();
  return result;
}
