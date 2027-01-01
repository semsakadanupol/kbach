// @vitest-environment jsdom
import { act, createElement, Profiler, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fillFront } from './fills';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

type Props = Record<string, unknown> & { children?: ReactNode };
let drawn: Props[] = [];
const shape = () => (props: Props) => {
  drawn.push(props);
  return createElement('i', null, props.children);
};
vi.mock('react-native-svg', () => ({ default: shape(), Path: shape(), G: shape(), Mask: shape(), ClipPath: shape(), Rect: shape(), Defs: shape() }));
vi.mock('react-native', () => {
  class Value {
    setValue() {}
    interpolate() {
      return 0;
    }
  }
  const run = () => ({ start() {}, stop() {} });
  return {
    // no createAnimatedComponent: Android crashes on an Animated shape's transform, so none is made
    Animated: { Value, View: (p: Props) => createElement('b', null, p.children), timing: run, loop: run, sequence: run, delay: run, add: () => new Value(), modulo: () => new Value() },
    Easing: { linear: (u: number) => u, bezier: () => (u: number) => u },
    AccessibilityInfo: {},
    Platform: { OS: 'android' },
    View: (p: Props) => createElement('b', null, p.children),
  };
});
const { Icon } = await import('./native');
const { between, newClock, play } = await import('./nativeParts');

// the screen's frames, stepped by hand
let frames: ((time: number) => void)[] = [];
const step = (time: number) => act(async () => frames.splice(0).forEach((f) => f(time)));
let root: Root;
beforeEach(() => {
  drawn = [];
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (f: (time: number) => void) => frames.push(f));
  root = createRoot(document.createElement('div'));
});
afterEach(async () => {
  await act(async () => root.unmount());
  await step(1e9); // the loop's last frame
  expect(frames).toEqual([]); // nothing left running
  vi.unstubAllGlobals();
});

describe('the clock of a moving icon', () => {
  it('waits, plays its rounds and ends at 1', async () => {
    const clock = newClock();
    play(clock, { duration: 100, delay: 50, rounds: 2 });
    const seen: number[] = [];
    for (const t of [1000, 1040, 1075, 1149, 1175, 1250]) {
      await step(t);
      seen.push(clock.time);
    }
    expect(seen).toEqual([0, 0, 0.25, 0.99, 0.25, 1]);
    expect(frames).toEqual([]);
  });

  it('shows the end at once for a duration of 0', async () => {
    const clock = newClock();
    play(clock, { duration: 0, rounds: Infinity });
    await step(5);
    expect(clock.time).toBe(1);
  });

  it('goes in straight lines between frames', () => {
    expect([0, 0.1, 0.2, 0.6, 1].map((u) => between([0, 0.2, 1], u)([0, 10, 30]))).toEqual([0, 5, 10, 20, 30]);
  });
});

describe('<Icon> moving on a phone', () => {
  it('moves the water with numbers, and ends as the icon', async () => {
    await act(async () => root.render(<Icon name="heart" variant="solid" animate="draw" duration={100} />));
    await step(0);
    drawn = [];
    await step(60);
    const mid = drawn.filter((p) => p.transform).map((p) => p.transform as number[]);
    expect(mid.length).toBeGreaterThan(0);
    expect(mid.every((m) => m.length === 6 && m.every(Number.isFinite))).toBe(true);
    drawn = [];
    await step(200);
    // at the end the filled look shows in full
    const { place, ahead } = fillFront('heart');
    const full = [place, ahead].flatMap((p) => [p.at(1, 1), p.undoneAt(1, 1)]).map(String);
    const last = drawn.filter((p) => p.transform).map((p) => String(p.transform));
    expect(last.length).toBeGreaterThan(0);
    expect(last.filter((matrix) => !full.includes(matrix))).toEqual([]);
  });

  it('draws all moving icons in one go each frame, and only their moving parts', async () => {
    const commits = vi.fn();
    await act(async () => root.render(
      <Profiler id="icons" onRender={commits}>
        <Icon name="heart" variant="solid" animate="fill" />
        <Icon name="clock" animate="auto" />
        <Icon name="bell" animate="draw" />
      </Profiler>,
    ));
    await step(0);
    commits.mockClear();
    drawn = [];
    await step(100);
    expect(commits).toHaveBeenCalledTimes(1);
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn.some((p) => p.viewBox)).toBe(false); // no Svg
  });

  it('can change to any other animation while it moves', async () => {
    const order = ['fill', 'pop', 'auto', 'spin', 'draw', 'ping', 'fill', undefined, 'auto', 'draw'] as const;
    for (const [k, animate] of order.entries()) {
      await act(async () => root.render(<Icon name="bell" variant="solid" animate={animate} />));
      await step(k * 50);
      await step(k * 50 + 20);
    }
    expect(frames.length).toBe(1); // one loop, for the last one
  });
});
