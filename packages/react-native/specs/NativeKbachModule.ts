/**
 * TurboModule spec for KbachModule. Codegen needs this exact `Native<Name>.ts` file name and a
 * default export of `TurboModuleRegistry.getEnforcing<Spec>(...)`. Codegen reads it (see
 * `codegenConfig` in package.json) and generates the glue that android/.../KbachModule.kt
 * implements.
 *
 * Every TurboModule call is synchronous, so the names need no `Sync` suffix.
 */
import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

export interface Spec extends TurboModule {
  generateCss(classString: string, themeJson: string): string;
  // A plain `number` becomes a Kotlin `Double`, which is what KbachModule.kt takes.
  resolveStyle(classString: string, themeJson: string, colorScheme: string, pressed: boolean, width: number): string;
}

export default TurboModuleRegistry.getEnforcing<Spec>('KbachModule');
