import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, useSyncExternalStore } from 'react';
import TestRenderer from 'react-test-renderer';

// Every import here is dynamic: a static one would load 'react-native' before `MockPressable` below
// exists, and the mock would throw.
let getGlobalDarkMode: () => boolean;
let toggleGlobalDarkMode: () => void;

// Reads the dark mode when called, like the real resolveStyle, so the tests can see the value
// change after a re-render.
const mockResolveStyle = vi.fn((classString: string, pressed?: boolean) => ({
  resolved: classString,
  pressed: pressed ?? false,
  dark: getGlobalDarkMode(),
}));

vi.mock('./nativeBridge', () => ({
  resolveStyle: mockResolveStyle,
}));

// A marker for Pressable, so tests can pass it as `type`. Appearance is mocked too:
// darkModeStore.ts calls Appearance.addChangeListener when it loads.
const MockPressable = () => null;
// Like RN's useWindowDimensions(): a snapshot with subscribers, so a width change re-renders the
// element by itself.
let mockWidth = 375;
let mockDimensionsSnapshot = { width: mockWidth, height: 812 };
const widthListeners = new Set<() => void>();
function setMockWidth(width: number): void {
  mockWidth = width;
  mockDimensionsSnapshot = { width, height: 812 };
  widthListeners.forEach((listener) => listener());
}
// Resets the width without notifying, so trees left by an earlier test don't re-render.
function resetMockWidthForTests(): void {
  mockWidth = 375;
  mockDimensionsSnapshot = { width: mockWidth, height: 812 };
}
vi.mock('react-native', () => ({
  Pressable: MockPressable,
  Appearance: {
    getColorScheme: () => 'light',
    addChangeListener: () => ({ remove: vi.fn() }),
  },
  useWindowDimensions: () =>
    useSyncExternalStore(
      (cb: () => void) => {
        widthListeners.add(cb);
        return () => widthListeners.delete(cb);
      },
      () => mockDimensionsSnapshot,
    ),
}));

describe('jsx-runtime (react-native)', () => {
  // Unmount every tree after each test, so leftover trees don't re-render and add to the next
  // test's call counts.
  const mountedRenderers: TestRenderer.ReactTestRenderer[] = [];
  function mount(el: Parameters<typeof TestRenderer.create>[0]): TestRenderer.ReactTestRenderer {
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
      renderer = TestRenderer.create(el);
    });
    mountedRenderers.push(renderer);
    return renderer;
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    const store = await import('./darkModeStore');
    getGlobalDarkMode = store.getGlobalDarkMode;
    toggleGlobalDarkMode = store.toggleGlobalDarkMode;
    store._resetForTests();
    resetMockWidthForTests();
    const dynamicTokens = await import('./dynamicTokens');
    dynamicTokens._resetForTests();
  });

  afterEach(() => {
    act(() => {
      mountedRenderers.forEach((renderer) => renderer.unmount());
    });
    mountedRenderers.length = 0;
  });

  it('resolves a plain-string className into the style prop, and puts className back on props too (for custom components)', async () => {
    const { jsx } = await import('./jsx-runtime');
    const el = jsx('View', { className: 'flex items-center' }, undefined);
    expect(mockResolveStyle).toHaveBeenCalledWith('flex items-center', false);
    expect((el as any).props.style).toEqual({ resolved: 'flex items-center', pressed: false, dark: false });
    // Host components ignore this extra prop; a custom component needs it to get `className`.
    expect((el as any).props.className).toBe('flex items-center');
  });

  it('merges an explicit inline style prop AFTER the resolved style (explicit wins on overlap)', async () => {
    const { jsx } = await import('./jsx-runtime');
    const el = jsx('View', { className: 'bg-blue-6', style: { opacity: 0.5 } }, undefined);
    expect((el as any).props.style).toEqual([{ resolved: 'bg-blue-6', pressed: false, dark: false }, { opacity: 0.5 }]);
  });

  it('passes through an element with no className prop at all, untouched', async () => {
    const { jsx } = await import('./jsx-runtime');
    const el = jsx('View', { testID: 'x' }, undefined);
    expect(mockResolveStyle).not.toHaveBeenCalled();
    expect((el as any).props.style).toBeUndefined();
    expect((el as any).props.testID).toBe('x');
  });

  it('does not resolve a non-string className — forwards untouched', async () => {
    const { jsx } = await import('./jsx-runtime');
    const classNameFn = (_: unknown) => 'active';
    const el = jsx('View', { className: classNameFn }, undefined);
    expect(mockResolveStyle).not.toHaveBeenCalled();
    expect((el as any).props.className).toBe(classNameFn);
  });

  it('gives a custom component (not a host primitive) a real className prop, not just a computed style', async () => {
    // A custom component: it needs both the computed style and the original className.
    const CustomWrapper = (_props: { className?: string }) => null;
    const { jsx } = await import('./jsx-runtime');
    const el = jsx(CustomWrapper, { className: 'flex-1 items-center' }, undefined);
    expect((el as any).props.className).toBe('flex-1 items-center');
    expect((el as any).props.style).toEqual({ resolved: 'flex-1 items-center', pressed: false, dark: false });
  });

  it('gives Pressable a style FUNCTION instead of a static value', async () => {
    const { Pressable } = await import('react-native');
    const { jsx } = await import('./jsx-runtime');
    const el = jsx(Pressable, { className: 'bg-blue-6 active:bg-blue-8' }, undefined);
    expect(typeof (el as any).props.style).toBe('function');
    // Not called yet — resolution is deferred until Pressable invokes it with real press state.
    expect(mockResolveStyle).not.toHaveBeenCalled();
  });

  it("Pressable's style function resolves with the press state it's called with", async () => {
    const { Pressable } = await import('react-native');
    const { jsx } = await import('./jsx-runtime');
    const el = jsx(Pressable, { className: 'active:bg-blue-8' }, undefined);
    const styleFn = (el as any).props.style as (state: { pressed: boolean }) => unknown;

    expect(styleFn({ pressed: false })).toEqual({ resolved: 'active:bg-blue-8', pressed: false, dark: false });
    expect(mockResolveStyle).toHaveBeenLastCalledWith('active:bg-blue-8', false);

    expect(styleFn({ pressed: true })).toEqual({ resolved: 'active:bg-blue-8', pressed: true, dark: false });
    expect(mockResolveStyle).toHaveBeenLastCalledWith('active:bg-blue-8', true);
  });

  it("calls a function-valued userStyle on Pressable with the press state too", async () => {
    const { Pressable } = await import('react-native');
    const { jsx } = await import('./jsx-runtime');
    const userStyleFn = vi.fn((state: { pressed: boolean }) => ({ opacity: state.pressed ? 0.5 : 1 }));
    const el = jsx(Pressable, { className: 'bg-blue-6', style: userStyleFn }, undefined);
    const styleFn = (el as any).props.style as (state: { pressed: boolean }) => unknown;

    expect(styleFn({ pressed: true })).toEqual([{ resolved: 'bg-blue-6', pressed: true, dark: false }, { opacity: 0.5 }]);
    expect(userStyleFn).toHaveBeenCalledWith({ pressed: true });
  });

  // A `dark:` element re-renders by itself when dark mode changes, with no ThemeProvider or
  // useTheme() in the tree. These tests render with TestRenderer, because the update comes from a
  // hook.
  describe('dark: reactivity (recomputes on its own, with no ancestor subscribed)', () => {
    it('re-resolves on its own when the store changes, picking up the new dark state', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'bg-blue-6 dark:bg-blue-8' }, undefined);

      const renderer = mount(el);
      expect(renderer.root.findByType('View' as any).props.style).toMatchObject({ dark: false });
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);

      act(() => {
        toggleGlobalDarkMode();
      });

      expect(mockResolveStyle).toHaveBeenCalledTimes(2);
      expect(renderer.root.findByType('View' as any).props.style).toMatchObject({ dark: true });
    });

    it('does not add any reactivity overhead for an element with no "dark:" class', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'flex bg-blue-6' }, undefined);
      mount(el);
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);

      act(() => {
        toggleGlobalDarkMode();
      });
      // Nothing subscribed this element, so it renders once.
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);
    });

    it('Pressable keeps its style-function shape even when wrapped for dark:', async () => {
      const { Pressable } = await import('react-native');
      const { jsx } = await import('./jsx-runtime');
      const el = jsx(Pressable, { className: 'bg-blue-6 dark:bg-blue-8 active:bg-blue-9' }, undefined);

      const renderer = mount(el);
      expect(typeof renderer.root.findByType(Pressable).props.style).toBe('function');
    });
  });

  describe('mode-aware color reactivity (a plain bg-<name> with no "dark:" text at all)', () => {
    // A `{ light, dark }` theme color used through a plain class (`bg-surface`) must also update on
    // a theme toggle, though the class has no `dark:`.
    beforeEach(async () => {
      const { setTheme } = await import('./theme');
      setTheme({
        colors: { surface: { light: '#f9fafb', dark: '#111827' } },
        spacing: {},
        screens: {},
        fontFamily: { sans: '', serif: '', mono: '' },
        darkMode: 'attribute',
        container: {},
      });
    });

    afterEach(async () => {
      const { setTheme, defaultTheme } = await import('./theme');
      setTheme(defaultTheme);
    });

    it('wraps a plain mode-aware-color class in ReactiveElement and re-resolves it on a theme toggle', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'bg-surface' }, undefined);

      const renderer = mount(el);
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);

      act(() => {
        toggleGlobalDarkMode();
      });

      expect(mockResolveStyle).toHaveBeenCalledTimes(2);
      expect(renderer.root.findByType('View' as any).props.style).toMatchObject({ dark: true });
    });
  });

  // Like the dark: tests, for `sm:`, `md:` …: the element re-renders by itself when the width
  // changes.
  describe('responsive-breakpoint reactivity (recomputes on its own on a width change)', () => {
    it('re-resolves on its own when the window width changes, with no ancestor re-rendering', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'flex sm:flex-row' }, undefined);
      mount(el);
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);

      act(() => {
        setMockWidth(900);
      });

      // Only the width store notified, so the second call came from the element's own subscription.
      expect(mockResolveStyle).toHaveBeenCalledTimes(2);
    });

    it('re-resolves on its own for an ARBITRARY min-[...]/max-[...] breakpoint too, not just named ones', async () => {
      // Arbitrary `min-[...]` and `max-[...]` breakpoints must update on a width change too.
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'flex min-[500px]:flex-row' }, undefined);
      mount(el);
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);

      act(() => {
        setMockWidth(900);
      });
      expect(mockResolveStyle).toHaveBeenCalledTimes(2);
    });

    // Opening a foldable is a width change: every way to write a width must follow it.
    it.each(['max-md:hidden', 'not-md:hidden', 'min-md:flex-row', 'not-max-md:flex-row', 'max-[600px]:hidden', 'dark:max-md:hidden', 'tablet:flex-row', 'max-tablet:hidden'])(
      're-resolves %s on its own when the width changes',
      async (cls) => {
        const { setTheme, defaultTheme } = await import('./theme');
        setTheme({ ...defaultTheme, screens: { ...defaultTheme.screens, tablet: 900 } });
        try {
          const { jsx } = await import('./jsx-runtime');
          mount(jsx('View', { className: 'flex ' + cls }, undefined));
          expect(mockResolveStyle).toHaveBeenCalledTimes(1);
          act(() => setMockWidth(951));
          expect(mockResolveStyle).toHaveBeenCalledTimes(2);
        } finally {
          setTheme(defaultTheme);
        }
      },
    );

    it('composes with dark: on the same element — either changing re-resolves it', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'bg-blue-6 dark:bg-blue-8 md:flex-row' }, undefined);
      mount(el);
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);

      act(() => {
        setMockWidth(900);
      });
      expect(mockResolveStyle).toHaveBeenCalledTimes(2);

      act(() => {
        toggleGlobalDarkMode();
      });
      expect(mockResolveStyle).toHaveBeenCalledTimes(3);
    });

    it('reacts to dark mode even when dark: is chained SECOND on the same token (e.g. "md:dark:bg-blue-8")', async () => {
      // A variant after another one ("md:dark:") must be found too.
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'md:dark:bg-blue-8' }, undefined);
      mount(el);
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);

      act(() => {
        toggleGlobalDarkMode();
      });
      expect(mockResolveStyle).toHaveBeenCalledTimes(2);
    });
  });

  // `var(--x)` in a className becomes the token's current value before resolveStyle sees it. The
  // mock echoes the class string back as `resolved`, so the tests can check the value.
  describe('dynamic tokens (var(--x) reactivity)', () => {
    it('substitutes a registered token value into the className before resolving', async () => {
      // A `var(--x)` element resolves when it renders, not when jsx() is called.
      const { setDynamicToken } = await import('./dynamicTokens');
      setDynamicToken('sidebar-width', '240px');
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'w-[var(--sidebar-width)]' }, undefined);
      const renderer = mount(el);
      expect(mockResolveStyle).toHaveBeenCalledWith('w-[240px]', false);
      expect(renderer.root.findByType('View' as any).props.style).toMatchObject({ resolved: 'w-[240px]' });
    });

    it('re-resolves on its own when the token value changes, with no ancestor re-rendering', async () => {
      const { setDynamicToken } = await import('./dynamicTokens');
      setDynamicToken('sidebar-width', '240px');
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'w-[var(--sidebar-width)]' }, undefined);
      const renderer = mount(el);
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);
      expect(renderer.root.findByType('View' as any).props.style).toMatchObject({ resolved: 'w-[240px]' });

      act(() => {
        setDynamicToken('sidebar-width', '320px');
      });

      // Only the token store notified, so the second call came from the element's own subscription.
      expect(mockResolveStyle).toHaveBeenCalledTimes(2);
      expect(renderer.root.findByType('View' as any).props.style).toMatchObject({ resolved: 'w-[320px]' });
    });
  });

  // Percentage calc() (`w-[calc(100%_-_3rem)]`): the value comes from the element's own layout,
  // from a simulated onLayout event.
  describe('percentage-relative calc() (measure-then-snap via onLayout)', () => {
    it('strips the calc(...%...) token before calling resolveStyle, and renders 100% first', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'bg-blue-6 w-[calc(100%_-_3rem)]' }, undefined);
      const renderer = mount(el);
      expect(mockResolveStyle).toHaveBeenCalledWith('bg-blue-6', false);
      const style = renderer.root.findByType('View' as any).props.style;
      expect(style.width).toBe('100%');
    });

    it('computes the real absolute width once onLayout reports the measured size', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'w-[calc(100%_-_3rem)]' }, undefined);
      const renderer = mount(el);

      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 100 } } });
      });

      // 390 * 100/100 - 48 (3rem) = 342
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(342);
    });

    it('resolves a nested-parens expression mixing division and subtraction (capability upgrade)', async () => {
      // A nested parenthesis "(100%/2)" must work too.
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'w-[calc((100%/2)-10px)]' }, undefined);
      const renderer = mount(el);

      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 100 } } });
      });

      // (390 / 2) - 10 = 185
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(185);
    });

    it('re-measures on a genuine window-size change (e.g. rotation), gated by useWindowDimensions', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'w-[calc(100%_-_3rem)]' }, undefined);
      const renderer = mount(el);

      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 100 } } });
      });
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(342);

      // A rotation changes the window size first, which makes the element measure again at '100%';
      // then onLayout reports the new parent size.
      act(() => {
        setMockWidth(900);
      });
      expect(renderer.root.findByType('View' as any).props.style.width).toBe('100%');

      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 800, height: 100 } } });
      });
      // 800 - 48 = 752
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(752);
    });

    it('does NOT compound a self-caused onLayout (applying the computed width) into a shrinking loop', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'w-[calc(100%_-_3rem)]' }, undefined);
      const renderer = mount(el);

      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 100 } } });
      });
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(342);

      // Applying width:342 fires onLayout again with 342. That must not count as a new parent size,
      // or the width keeps shrinking.
      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 342, height: 100 } } });
      });
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(342);

      // Any onLayout without a window size change is ignored.
      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 341, height: 100 } } });
      });
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(342);
    });

    it('composes with a caller-provided onLayout handler instead of replacing it', async () => {
      const { jsx } = await import('./jsx-runtime');
      const userOnLayout = vi.fn();
      const el = jsx('View', { className: 'w-[calc(100%_-_3rem)]', onLayout: userOnLayout }, undefined);
      const renderer = mount(el);

      const event = { nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 100 } } };
      act(() => {
        renderer.root.findByType('View' as any).props.onLayout(event);
      });

      expect(userOnLayout).toHaveBeenCalledWith(event);
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(342);
    });
  });

  // min(), max() and clamp() with a percentage (`min(50%,20rem)`) work the same way as calc().
  describe('percentage-relative min()/max()/clamp() (measure-then-snap via onLayout)', () => {
    it('computes min(percent, constant) once onLayout reports the measured size', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'w-[min(50%,20rem)]' }, undefined);
      const renderer = mount(el);

      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 1000, height: 100 } } });
      });
      // 50% of 1000 = 500, vs a fixed 320 (20rem) — min is 320.
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(320);

      // Another onLayout without a window size change is ignored, as with calc().
      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 100 } } });
      });
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(320);

      // A genuine window-size change resets and re-probes, same as calc().
      act(() => {
        setMockWidth(900);
      });
      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 500, height: 100 } } });
      });
      // 50% of 500 = 250, below the 320 cap — min is 250.
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(250);
    });

    it('computes clamp(min, preferred%, max) once onLayout reports the measured size', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'w-[clamp(16rem,50%,32rem)]' }, undefined);
      const renderer = mount(el);

      act(() => {
        renderer.root.findByType('View' as any).props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 100 } } });
      });
      // 50% of 400 = 200, below the 256px (16rem) floor — clamps up to 256.
      expect(renderer.root.findByType('View' as any).props.style.width).toBe(256);
    });
  });

  // hover:, focus: and disabled: are handled before resolveStyle (see stateVariants.ts). These
  // tests check the class string resolveStyle got: the variant removed when the state holds, the
  // class dropped when it doesn't.
  describe('hover:/focus:/disabled: state modifiers', () => {
    it('drops a hover: token until onHoverIn fires, and restores it on onHoverOut', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'flex hover:bg-red-6' }, undefined);
      const renderer = mount(el);
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex', false);

      act(() => {
        renderer.root.findByType('View' as any).props.onHoverIn({});
      });
      // The satisfied `hover:` becomes a `_kbon:` specificity marker rather
      // than being stripped to nothing — see substituteStateModifiers.
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex _kbon:bg-red-6', false);

      act(() => {
        renderer.root.findByType('View' as any).props.onHoverOut({});
      });
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex', false);
    });

    it('composes with a caller-provided onHoverIn/onHoverOut instead of replacing it', async () => {
      const { jsx } = await import('./jsx-runtime');
      const userOnHoverIn = vi.fn();
      const el = jsx('View', { className: 'hover:bg-red-6', onHoverIn: userOnHoverIn }, undefined);
      const renderer = mount(el);

      const event = { fake: true };
      act(() => {
        renderer.root.findByType('View' as any).props.onHoverIn(event);
      });
      expect(userOnHoverIn).toHaveBeenCalledWith(event);
      expect(mockResolveStyle).toHaveBeenLastCalledWith('_kbon:bg-red-6', false);
    });

    it('drops a focus: token until onFocus fires, and restores it on onBlur', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'flex focus:ring-2' }, undefined);
      const renderer = mount(el);
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex', false);

      act(() => {
        renderer.root.findByType('View' as any).props.onFocus({});
      });
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex _kbon:ring-2', false);

      act(() => {
        renderer.root.findByType('View' as any).props.onBlur({});
      });
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex', false);
    });

    it('requires BOTH states to hold for a chained hover:focus: token', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'hover:focus:bg-red-6' }, undefined);
      const renderer = mount(el);

      act(() => {
        renderer.root.findByType('View' as any).props.onHoverIn({});
      });
      // Hover alone isn't enough — focus hasn't fired yet.
      expect(mockResolveStyle).toHaveBeenLastCalledWith('', false);

      act(() => {
        renderer.root.findByType('View' as any).props.onFocus({});
      });
      // Two satisfied modifiers -> two `_kbon:` markers, so a chained
      // `hover:focus:` token still outweighs a single-modifier one.
      expect(mockResolveStyle).toHaveBeenLastCalledWith('_kbon:_kbon:bg-red-6', false);
    });

    it('a satisfied hover: variant wins over a plain class for the same property regardless of order', async () => {
      // A held `hover:` becomes a `_kbon:` marker that counts toward specificity, so the hover
      // color wins whether it's written before or after the base class.
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'hover:bg-blue-6 bg-red-6' }, undefined);
      const renderer = mount(el);
      expect(mockResolveStyle).toHaveBeenLastCalledWith('bg-red-6', false);

      act(() => {
        renderer.root.findByType('View' as any).props.onHoverIn({});
      });
      expect(mockResolveStyle).toHaveBeenLastCalledWith('_kbon:bg-blue-6 bg-red-6', false);
    });

    it('does not wrap in ReactiveElement for disabled: alone, and reacts via ordinary prop flow', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'flex disabled:opacity-50', disabled: false }, undefined);
      const renderer = mount(el);
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex', false);

      act(() => {
        renderer.update(jsx('View', { className: 'flex disabled:opacity-50', disabled: true }, undefined) as any);
      });
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex _kbon:opacity-50', false);
    });
  });

  // data-[...]:, aria-[...]: and the aria-* shortcuts read the element's own props, like disabled:.
  describe('data-[...]:/aria-[...]:/static aria-* shortcut modifiers', () => {
    it('resolves aria-[key=value]: against the matching aria-* prop', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'flex aria-[expanded=true]:opacity-100', 'aria-expanded': false }, undefined);
      const renderer = mount(el);
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex', false);

      act(() => {
        renderer.update(
          jsx('View', { className: 'flex aria-[expanded=true]:opacity-100', 'aria-expanded': true }, undefined) as any,
        );
      });
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex _kbon:opacity-100', false);
    });

    it('resolves data-[key=value]: against the matching data-* prop', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'flex data-[state=open]:opacity-100', 'data-state': 'closed' }, undefined);
      mount(el);
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex', false);
    });

    it('resolves the static aria-* shortcuts (aria-expanded, aria-selected, ...)', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'flex aria-selected:bg-blue-8', 'aria-selected': true }, undefined);
      mount(el);
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex _kbon:bg-blue-8', false);
    });

    it('requires every modifier on a chained token to hold, same as hover:focus: already requires both', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx(
        'View',
        { className: 'flex disabled:aria-expanded:opacity-50', disabled: true, 'aria-expanded': false },
        undefined,
      );
      mount(el);
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex', false);
    });
  });

  // The runtime expands variant groups before reading the string, so a variant inside a group
  // (`active:(dark:...)`) still makes the element update on a theme toggle or width change, and
  // still gets hover and focus handlers.
  describe('variant groups', () => {
    it('applies a hover: group once hovered, each class in it', async () => {
      const { jsx } = await import('./jsx-runtime');
      const el = jsx('View', { className: 'flex hover:(bg-red-6 opacity-50)' }, undefined);
      const renderer = mount(el);
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex', false);

      act(() => {
        renderer.root.findByType('View' as any).props.onHoverIn({});
      });
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex _kbon:bg-red-6 _kbon:opacity-50', false);
    });

    it('applies a disabled: group, and a focus: written first inside another group', async () => {
      const { jsx } = await import('./jsx-runtime');
      mount(jsx('View', { className: 'flex disabled:(opacity-50 bg-red-6)', disabled: true }, undefined));
      expect(mockResolveStyle).toHaveBeenLastCalledWith('flex _kbon:opacity-50 _kbon:bg-red-6', false);

      const renderer = mount(jsx('View', { className: 'flex active:(focus:ring-2)' }, undefined));
      expect(typeof renderer.root.findByType('View' as any).props.onFocus).toBe('function');
    });

    it('re-resolves on a theme toggle for a dark: written first inside a group', async () => {
      const { jsx } = await import('./jsx-runtime');
      const renderer = mount(jsx('View', { className: 'p-4 active:(dark:bg-blue-9)' }, undefined));
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);
      act(() => {
        toggleGlobalDarkMode();
      });
      expect(mockResolveStyle).toHaveBeenCalledTimes(2);
      expect(renderer.root.findByType('View' as any).props.style).toMatchObject({ dark: true });
    });

    it('re-resolves on a width change for a breakpoint written first inside a group', async () => {
      const { jsx } = await import('./jsx-runtime');
      mount(jsx('View', { className: 'p-4 active:(md:p-8)' }, undefined));
      expect(mockResolveStyle).toHaveBeenCalledTimes(1);
      act(() => {
        setMockWidth(900);
      });
      expect(mockResolveStyle).toHaveBeenCalledTimes(2);
    });

    it('reacts to the variants a compose name stands for (kbach.config.js compose)', async () => {
      const { setTheme, defaultTheme } = await import('./theme');
      setTheme({ ...defaultTheme, compose: { card: 'p-4 dark:bg-blue-9', link: 'hover:underline' } });
      try {
        const { jsx } = await import('./jsx-runtime');
        mount(jsx('View', { className: 'card' }, undefined));
        expect(mockResolveStyle).toHaveBeenLastCalledWith('p-4 dark:bg-blue-9', false);
        act(() => {
          toggleGlobalDarkMode();
        });
        expect(mockResolveStyle).toHaveBeenCalledTimes(2);

        const renderer = mount(jsx('View', { className: 'flex link' }, undefined));
        act(() => {
          renderer.root.findByType('View' as any).props.onHoverIn({});
        });
        expect(mockResolveStyle).toHaveBeenLastCalledWith('_kbon:underline _kbown flex', false);
      } finally {
        setTheme(defaultTheme);
      }
    });

    it('keeps the className a custom component receives as written', async () => {
      const { jsx } = await import('./jsx-runtime');
      function Custom(_props: { className?: string }) {
        return null;
      }
      const renderer = mount(jsx(Custom, { className: 'p-4 hover:(bg-red-6)' }, undefined));
      expect(renderer.root.findByType(Custom).props.className).toBe('p-4 hover:(bg-red-6)');
    });
  });
});
