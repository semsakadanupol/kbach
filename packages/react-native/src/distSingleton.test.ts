import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

/**
 * Checks that the built CJS files share one copy of theme.ts, darkModeStore.ts and
 * dynamicTokens.ts. esbuild can't split CommonJS, so without the `external` setup in tsup.config.ts
 * each entry (index.js, jsx-runtime.js, ...) gets its own copy, and `useTheme().toggle()` doesn't
 * reach `dark:` classes.
 *
 * This reads dist/ as text. Loading the built files doesn't work: their `require("react-native")`
 * skips `vi.mock`.
 *
 * Skipped when dist/ doesn't exist; run `npm run build` first.
 */

const distDir = join(__dirname, '..', 'dist');
const distExists = existsSync(join(distDir, 'index.js'));

// Names that only exist inside these modules' own code. If one shows up in another entry, that
// entry has its own copy. Exported names like `seedDefaultMode` can't be used: they show up as
// property reads in every entry that re-exports them.
const DARK_MODE_STORE_OWN_IDENTIFIERS = ['hasExplicitChoice', 'resolveIsDark'];
const THEME_OWN_IDENTIFIERS = ['activeThemeJson', 'defaultTheme ='];
const DYNAMIC_TOKENS_OWN_IDENTIFIERS = ['setProperty'];

// Every CJS entry needs theme.ts; jsx-runtime.web.js reaches it only through the shared
// nativeBridge.web.js. darkModeStore.ts and dynamicTokens.ts are needed by every entry except
// jsx-runtime.web.js, where `dark:` and `var(--x)` are plain CSS.
const cjsEntries = ['index.js', 'index.web.js', 'jsx-runtime.js', 'jsx-runtime.web.js', 'jsx-dev-runtime.js', 'jsx-dev-runtime.web.js'];
const entriesThatUseDarkModeStore = new Set(cjsEntries.filter((f) => f !== 'jsx-runtime.web.js'));
const entriesThatUseDynamicTokens = new Set(cjsEntries.filter((f) => f !== 'jsx-runtime.web.js' && f !== 'jsx-dev-runtime.web.js'));

describe.skipIf(!distExists)('dist/ build output — darkModeStore/theme/dynamicTokens are shared, not inlined per-entry', () => {
  it('darkModeStore.js, theme.js, and dynamicTokens.js exist as their own sibling CJS files', () => {
    expect(existsSync(join(distDir, 'darkModeStore.js'))).toBe(true);
    expect(existsSync(join(distDir, 'theme.js'))).toBe(true);
    expect(existsSync(join(distDir, 'dynamicTokens.js'))).toBe(true);
  });

  it.each(cjsEntries)('%s requires the shared theme/darkModeStore/dynamicTokens files rather than inlining them', (file) => {
    const content = readFileSync(join(distDir, file), 'utf-8');
    if (file !== 'jsx-runtime.web.js') expect(content).toMatch(/require\(["']\.\/theme["']\)/);
    if (entriesThatUseDarkModeStore.has(file)) {
      expect(content).toMatch(/require\(["']\.\/darkModeStore["']\)/);
    }
    if (entriesThatUseDynamicTokens.has(file)) {
      expect(content).toMatch(/require\(["']\.\/dynamicTokens["']\)/);
    }
    for (const id of DARK_MODE_STORE_OWN_IDENTIFIERS) {
      expect(content, `${file} should not inline darkModeStore's own "${id}"`).not.toContain(id);
    }
    for (const id of THEME_OWN_IDENTIFIERS) {
      expect(content, `${file} should not inline theme's own "${id}"`).not.toContain(id);
    }
    for (const id of DYNAMIC_TOKENS_OWN_IDENTIFIERS) {
      expect(content, `${file} should not inline dynamicTokens' own "${id}"`).not.toContain(id);
    }
  });

  // The web engine and its stylesheet: one copy for all three web entries. With a copy each, the rules
  // the runtime collects on a server never reach index.web's <KbachStyles />, and each entry starts
  // its own WASM engine.
  const webEntries = ['index.web.js', 'jsx-runtime.web.js', 'jsx-dev-runtime.web.js'];
  it.each(webEntries)('%s requires the shared nativeBridge.web and cssInjector.web files', (file) => {
    const content = readFileSync(join(distDir, file), 'utf-8');
    expect(content).toMatch(/require\(["']\.\/nativeBridge\.web["']\)/);
    for (const id of ['serverRules', 'SERVER_RULE_LIMIT', 'resolveClassNameCache']) {
      expect(content, `${file} should not inline its own "${id}"`).not.toContain(id);
    }
  });

  it('index.web.js reads the same cssInjector.web file the runtime writes to', () => {
    expect(readFileSync(join(distDir, 'index.web.js'), 'utf-8')).toMatch(/require\(["']\.\/cssInjector\.web["']\)/);
    expect(readFileSync(join(distDir, 'nativeBridge.web.js'), 'utf-8')).toMatch(/require\(["']\.\/cssInjector\.web["']\)/);
  });
});
