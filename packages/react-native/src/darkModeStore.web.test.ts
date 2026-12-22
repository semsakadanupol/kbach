// @vitest-environment jsdom
// Expo Web also uses darkModeStore.ts, and needs it to write to the page. These tests run in jsdom
// to check that; the other darkModeStore tests run in node.
import { describe, it, expect, beforeEach, vi } from 'vitest';

function mockAppearance(prefersDark: boolean): void {
  vi.doMock('react-native', () => ({
    Appearance: {
      getColorScheme: () => (prefersDark ? 'dark' : 'light'),
      addChangeListener: () => ({ remove: vi.fn() }),
    },
  }));
}

async function freshStore() {
  vi.resetModules();
  return import('./darkModeStore');
}

// Resets once and imports both modules from that reset, so `setTheme()` and `darkModeStore` share
// the same `./theme` copy.
async function freshStoreWithTheme(darkMode: import('./theme').ThemeConfig['darkMode']) {
  vi.resetModules();
  const { setTheme, defaultTheme } = await import('./theme');
  setTheme({ ...defaultTheme, darkMode });
  const store = await import('./darkModeStore');
  return { ...store, resetTheme: () => setTheme(defaultTheme) };
}

describe('darkModeStore applyToDom (react-native, Expo Web)', () => {
  beforeEach(() => {
    vi.doUnmock('react-native');
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('dark', 'light');
  });

  it('writes data-theme on module load, matching the default "attribute" strategy', async () => {
    mockAppearance(true);
    await freshStore();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('updates data-theme when setGlobalThemeMode is called — this is the toggle() bug itself', async () => {
    mockAppearance(false);
    const { setGlobalThemeMode } = await freshStore();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    setGlobalThemeMode('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('honors the "class" darkMode strategy instead of the attribute default', async () => {
    mockAppearance(false);
    const { setGlobalThemeMode, resetTheme } = await freshStoreWithTheme('class');
    setGlobalThemeMode('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();
    resetTheme();
  });

  it('the "media" strategy writes nothing to the DOM at all — the generated @media query tracks the OS directly', async () => {
    mockAppearance(false);
    const { setGlobalThemeMode, getGlobalDarkMode, resetTheme } = await freshStoreWithTheme('media');
    setGlobalThemeMode('dark');
    expect(getGlobalDarkMode()).toBe(true); // still accurate for JS consumers
    expect(document.documentElement.getAttribute('data-theme')).toBeNull();
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    resetTheme();
  });

  it('applyKbachConfig() (config.ts) re-syncs the DOM immediately when switching strategy — reproduces a real "system theme not detected" bug found via a headless-browser check', async () => {
    // System prefers dark. The store's first write runs before the app's applyKbachConfig.
    mockAppearance(true);
    vi.resetModules();
    const { applyKbachConfig } = await import('./config');
    // applyKbachConfig must write the dark state to the page under the new strategy.
    applyKbachConfig({ darkMode: 'attribute' });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('remembers the choice across a reload: saved in localStorage, read when the store loads', async () => {
    mockAppearance(false);
    const first = await freshStore();
    first.setGlobalThemeMode('dark');
    expect(window.localStorage.getItem('kbach-theme')).toBe('dark');

    const reloaded = await freshStore();
    expect(reloaded.getGlobalThemeMode()).toBe('dark');
    expect(reloaded.getGlobalDarkMode()).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('a saved choice wins over <ThemeProvider defaultMode>', async () => {
    mockAppearance(false);
    window.localStorage.setItem('kbach-theme', 'light');
    const { seedDefaultMode, getGlobalThemeMode } = await freshStore();
    seedDefaultMode('dark');
    expect(getGlobalThemeMode()).toBe('light');
  });

  it('ignores a saved value that is not a mode', async () => {
    mockAppearance(true);
    window.localStorage.setItem('kbach-theme', 'purple');
    const { getGlobalThemeMode, getGlobalDarkMode } = await freshStore();
    expect(getGlobalThemeMode()).toBe('system');
    expect(getGlobalDarkMode()).toBe(true);
  });
});
