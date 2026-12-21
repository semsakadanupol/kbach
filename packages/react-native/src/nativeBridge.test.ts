import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetColorScheme = vi.fn(() => 'light' as 'light' | 'dark' | null);
const mockAddChangeListener = vi.fn(() => ({ remove: vi.fn() }));
const mockDimensionsGet = vi.fn(() => ({ width: 375, height: 812 }));

vi.mock('react-native', () => ({
  Appearance: { getColorScheme: mockGetColorScheme, addChangeListener: mockAddChangeListener },
  Dimensions: { get: mockDimensionsGet },
}));

describe('nativeBridge', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetColorScheme.mockReturnValue('light');
    mockDimensionsGet.mockReturnValue({ width: 375, height: 812 });
    // darkModeStore.ts reads the OS scheme once when it loads, so each test needs a fresh module.
    vi.resetModules();
    warnSpy?.mockRestore();
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  it('turns classes into a style object with the JS engine', async () => {
    const { resolveStyle } = await import('./nativeBridge');
    expect(resolveStyle('flex items-center p-4')).toEqual({ display: 'flex', alignItems: 'center', padding: 16 });
  });

  it('follows the OS color scheme for dark:', async () => {
    mockGetColorScheme.mockReturnValue('dark');
    const { resolveStyle } = await import('./nativeBridge');
    expect(resolveStyle('opacity-100 dark:opacity-50')).toEqual({ opacity: 0.5 });
  });

  it('follows setGlobalThemeMode over the OS scheme', async () => {
    const { resolveStyle } = await import('./nativeBridge');
    const { setGlobalThemeMode } = await import('./darkModeStore');
    expect(resolveStyle('opacity-100 dark:opacity-50')).toEqual({ opacity: 1 });
    setGlobalThemeMode('dark');
    expect(resolveStyle('opacity-100 dark:opacity-50')).toEqual({ opacity: 0.5 });
  });

  it('turns active: on only when pressed', async () => {
    const { resolveStyle } = await import('./nativeBridge');
    expect(resolveStyle('opacity-100 active:opacity-50')).toEqual({ opacity: 1 });
    expect(resolveStyle('opacity-100 active:opacity-50', true)).toEqual({ opacity: 0.5 });
  });

  it('picks breakpoints from the window width, read on every call', async () => {
    const { resolveStyle } = await import('./nativeBridge');
    expect(resolveStyle('p-2 md:p-4')).toEqual({ padding: 8 });
    mockDimensionsGet.mockReturnValue({ width: 800, height: 600 });
    expect(resolveStyle('p-2 md:p-4')).toEqual({ padding: 16 });
  });

  it('returns a fresh copy each time, so changing one result leaves the cache alone', async () => {
    const { resolveStyle } = await import('./nativeBridge');
    const first = resolveStyle('p-4');
    first.padding = 99;
    expect(resolveStyle('p-4')).toEqual({ padding: 16 });
  });

  it('clears the cache when the theme changes', async () => {
    const { resolveStyle } = await import('./nativeBridge');
    const { setTheme, getTheme } = await import('./theme');
    expect(resolveStyle('bg-brand')).toEqual({});
    setTheme({ ...getTheme(), colors: { ...getTheme().colors, brand: '#ff0000' } });
    expect(resolveStyle('bg-brand')).toEqual({ backgroundColor: '#ff0000' });
  });

  describe('warnings', () => {
    it('drops a value React Native cannot use and warns once, naming the className', async () => {
      const { resolveStyle } = await import('./nativeBridge');
      expect(resolveStyle('w-[calc(50%-8px)]').width).toBeUndefined();
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0]![0]).toContain('calc(50%-8px)');
    });

    it('prints the same warning only once, even across many calls and widths', async () => {
      const { resolveStyle } = await import('./nativeBridge');
      resolveStyle('w-[calc(50%-8px)]');
      mockDimensionsGet.mockReturnValue({ width: 800, height: 600 });
      resolveStyle('w-[calc(50%-8px)]');
      resolveStyle('w-[calc(50%-8px)]', true);
      expect(warnSpy).toHaveBeenCalledTimes(1);
    });

    it('marks the class the warning is about inside a long className', async () => {
      const { resolveStyle } = await import('./nativeBridge');
      resolveStyle('flex p-[calc(100%-4px)] items-center');
      expect(warnSpy.mock.calls[0]![0]).toContain('flex »p-[calc(100%-4px)]« items-center');
    });

    it('caps the set of printed warnings instead of growing it without bound', async () => {
      const { resolveStyle } = await import('./nativeBridge');
      // 501 different warnings (one past WARNED_MESSAGES_MAX), then the first again. The set was
      // cleared at 500, so it prints again: 502 calls. (The style cache, also capped at 500, no
      // longer holds the first class either, so it's resolved again.)
      for (let i = 0; i < 501; i++) resolveStyle(`w-[calc(50%-${i + 1}px)]`);
      resolveStyle('w-[calc(50%-1px)]');
      expect(warnSpy).toHaveBeenCalledTimes(502);
    });

    it('stays quiet in a release build', async () => {
      (globalThis as { __DEV__?: boolean }).__DEV__ = false;
      try {
        const { resolveStyle } = await import('./nativeBridge');
        resolveStyle('w-[calc(50%-8px)]');
        expect(warnSpy).not.toHaveBeenCalled();
      } finally {
        delete (globalThis as { __DEV__?: boolean }).__DEV__;
      }
    });
  });
});
