import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockResolveStyle = vi.fn(
  (_classString: string, _themeJson: string, _colorScheme: string, _pressed: boolean, _width: number) => '{"display":"flex"}',
);
const mockGetColorScheme = vi.fn(() => 'light' as 'light' | 'dark' | null);
const mockGet = vi.fn(() => ({ resolveStyle: mockResolveStyle }) as { resolveStyle: typeof mockResolveStyle } | null);
const mockAddChangeListener = vi.fn(() => ({ remove: vi.fn() }));
const mockDimensionsGet = vi.fn(() => ({ width: 375, height: 812 }));

vi.mock('react-native', () => ({
  TurboModuleRegistry: { get: mockGet },
  Appearance: { getColorScheme: mockGetColorScheme, addChangeListener: mockAddChangeListener },
  Dimensions: { get: mockDimensionsGet },
}));

describe('nativeBridge', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetColorScheme.mockReturnValue('light');
    mockGet.mockReturnValue({ resolveStyle: mockResolveStyle });
    // darkModeStore.ts reads the OS scheme once when it loads, so each test needs a fresh module.
    vi.resetModules();
  });

  it('gets the KbachModule TurboModule by name', async () => {
    const { resolveStyle } = await import('./nativeBridge');
    resolveStyle('flex');
    expect(mockGet).toHaveBeenCalledWith('KbachModule');
  });

  it('falls back to the pure-JS engine when the TurboModule is not registered (Expo Go)', async () => {
    mockGet.mockReturnValue(null);
    const { resolveStyle } = await import('./nativeBridge');
    expect(resolveStyle('flex items-center bg-blue-6')).toEqual({
      display: 'flex',
      alignItems: 'center',
      backgroundColor: expect.any(String),
    });
    // The native module was never called at all — this went through the JS engine.
    expect(mockResolveStyle).not.toHaveBeenCalled();
  });

  it('passes the current color scheme through as the third arg', async () => {
    mockGetColorScheme.mockReturnValue('dark');
    const { resolveStyle } = await import('./nativeBridge');
    resolveStyle('dark:bg-blue-8');
    expect(mockResolveStyle).toHaveBeenCalledWith('dark:bg-blue-8', expect.any(String), 'dark', false, expect.any(Number));
  });

  it('parses the JSON string returned by the native module', async () => {
    mockResolveStyle.mockReturnValue('{"display":"flex","backgroundColor":"#2563eb"}');
    const { resolveStyle } = await import('./nativeBridge');
    expect(resolveStyle('flex bg-blue-6')).toEqual({ display: 'flex', backgroundColor: '#2563eb' });
  });

  it('reflects an explicit setGlobalThemeMode override, not just the raw OS scheme', async () => {
    // The OS itself still reports light, but an explicit override should win.
    mockGetColorScheme.mockReturnValue('light');
    const { resolveStyle } = await import('./nativeBridge');
    const { setGlobalThemeMode } = await import('./darkModeStore');
    setGlobalThemeMode('dark');
    resolveStyle('dark:bg-blue-8');
    expect(mockResolveStyle).toHaveBeenCalledWith('dark:bg-blue-8', expect.any(String), 'dark', false, expect.any(Number));
  });

  describe('__kbachWarnings (native/JNI path)', () => {
    it('strips the __kbachWarnings key out of the returned style object', async () => {
      mockResolveStyle.mockReturnValue('{"width":"50%","__kbachWarnings":["some warning"]}');
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { resolveStyle } = await import('./nativeBridge');
      expect(resolveStyle('w-1/2 w-[calc(50%-8px)]')).toEqual({ width: '50%' });
      warnSpy.mockRestore();
    });

    it('console.warns each embedded warning, including the className that produced it', async () => {
      mockResolveStyle.mockReturnValue('{"__kbachWarnings":["Kbach: bad value"]}');
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { resolveStyle } = await import('./nativeBridge');
      resolveStyle('w-[calc(50%-8px)]');
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0]![0]).toContain('Kbach: bad value');
      expect(warnSpy.mock.calls[0]![0]).toContain('w-[calc(50%-8px)]');
      warnSpy.mockRestore();
    });

    it('prints the exact same warning only once, even across many resolveStyle calls', async () => {
      mockResolveStyle.mockReturnValue('{"__kbachWarnings":["Kbach: bad value"]}');
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { resolveStyle } = await import('./nativeBridge');
      resolveStyle('w-[calc(50%-8px)]');
      resolveStyle('w-[calc(50%-8px)]');
      resolveStyle('w-[calc(50%-8px)]');
      expect(warnSpy).toHaveBeenCalledTimes(1);
      warnSpy.mockRestore();
    });

    it('brackets the offending token inside a long className, not just the token alone', async () => {
      // The quoted class in the warning is marked »« inside the full className.
      mockResolveStyle.mockReturnValue(
        '{"__kbachWarnings":["[Kbach] \\"text-cetner\\" doesn\'t match any known Kbach utility — did you mean \\"text-center\\"? (skipped)"]}',
      );
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { resolveStyle } = await import('./nativeBridge');
      resolveStyle('h-10 rounded-lg text-cetner items-center justify-center');
      expect(warnSpy.mock.calls[0]![0]).toContain('h-10 rounded-lg »text-cetner« items-center justify-center');
      warnSpy.mockRestore();
    });

    it('brackets the enclosing token for an "invalid value" warning, whose quoted text is a normalized VALUE not a whole token', async () => {
      // The quoted text is only the value, with spaces added around "-" ("calc(100% - 4px)"), so
      // the match ignores spaces and looks inside the class.
      mockResolveStyle.mockReturnValue(
        '{"__kbachWarnings":["[Kbach] \\"calc(100% - 4px)\\" isn\'t a valid native value for \\"padding\\" — dropped."]}',
      );
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { resolveStyle } = await import('./nativeBridge');
      resolveStyle('flex p-[calc(100%-4px)] items-center');
      expect(warnSpy.mock.calls[0]![0]).toContain('flex »p-[calc(100%-4px)]« items-center');
      warnSpy.mockRestore();
    });

    it('falls back to the unbracketed className when the warning names no exact token', async () => {
      // No quoted segment in the message at all — must not throw, must not
      // mangle the className.
      mockResolveStyle.mockReturnValue('{"__kbachWarnings":["Kbach: bad value with no quoted token"]}');
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { resolveStyle } = await import('./nativeBridge');
      resolveStyle('flex p-4');
      expect(warnSpy.mock.calls[0]![0]).toContain('From className: "flex p-4"');
      expect(warnSpy.mock.calls[0]![0]).not.toContain('»');
      warnSpy.mockRestore();
    });

    it('caps the warning dedup set instead of growing it without bound', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { resolveStyle } = await import('./nativeBridge');

      // 501 different warnings (one past WARNED_MESSAGES_MAX), then the first again. The set was
      // cleared at 500, so it prints again: 502 calls.
      for (let i = 0; i < 501; i++) {
        mockResolveStyle.mockReturnValue(`{"__kbachWarnings":["Kbach: bad value ${i}"]}`);
        resolveStyle(`w-[calc(50%-${i}px)]`);
      }
      mockResolveStyle.mockReturnValue('{"__kbachWarnings":["Kbach: bad value 0"]}');
      resolveStyle('w-[calc(50%-0px)]');

      expect(warnSpy).toHaveBeenCalledTimes(502);
      warnSpy.mockRestore();
    });
  });

  describe('warnings from the jsEngine fallback path (Expo Go)', () => {
    it('console.warns when the JS engine drops an unresolvable arbitrary value', async () => {
      mockGet.mockReturnValue(null);
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const { resolveStyle } = await import('./nativeBridge');
      const style = resolveStyle('w-[calc(50%-8px)]');
      expect(style.width).toBeUndefined();
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0]![0]).toContain('calc(50%-8px)');
      warnSpy.mockRestore();
    });
  });
});
