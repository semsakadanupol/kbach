import { describe, it, expect, afterEach, vi } from 'vitest';
import { defaultTheme, setTheme, getTheme, getThemeJson } from './theme';

describe('setTheme', () => {
  afterEach(() => {
    setTheme(defaultTheme);
  });

  it('keeps the SAME object reference across a call with content-identical data', () => {
    // babel-plugin.js runs applyKbachConfig() in every file, so the same theme must not become a
    // new object each time.
    setTheme({ ...defaultTheme });
    const first = getTheme();
    setTheme({ ...defaultTheme });
    const second = getTheme();
    expect(second).toBe(first);
  });

  it('does replace the reference when the content actually differs', () => {
    setTheme(defaultTheme);
    const first = getTheme();
    setTheme({ ...defaultTheme, darkMode: 'class' });
    const second = getTheme();
    expect(second).not.toBe(first);
    expect(second.darkMode).toBe('class');
  });

  it('keeps getThemeJson() in sync only when the theme actually changes', () => {
    setTheme(defaultTheme);
    const firstJson = getThemeJson();
    setTheme({ ...defaultTheme });
    expect(getThemeJson()).toBe(firstJson);
    setTheme({ ...defaultTheme, darkMode: 'class' });
    expect(getThemeJson()).not.toBe(firstJson);
  });

  it('shares state across two SEPARATE module instances via globalThis — the real bug this guards against', async () => {
    // On Expo Web the package loads twice in one bundle: the app's `import` gets dist/index.web.mjs
    // and the Babel plugin's `require` gets dist/index.web.js. `vi.resetModules()` and a new
    // `import()` give two copies the same way; a theme set in one must be seen by the other.
    vi.resetModules();
    const moduleA = await import('./theme');
    vi.resetModules();
    const moduleB = await import('./theme');

    const customTheme = { ...moduleA.defaultTheme, colors: { ...moduleA.defaultTheme.colors, brandPrimary: '#ff6b35' } };
    moduleA.setTheme(customTheme);

    expect(moduleB.getTheme().colors.brandPrimary).toBe('#ff6b35');

    // Reset the shared theme so later tests start clean.
    moduleB.setTheme(moduleB.defaultTheme);
  });
});
