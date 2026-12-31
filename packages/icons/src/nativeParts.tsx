import { createElement, useEffect, useState, type ComponentType, type ReactNode } from 'react';

type Props = Record<string, unknown>;

/** Where an icon's round is, from 0 to 1, and the parts to tell when it changes. */
export type Clock = { u: number; parts: Set<(u: number) => void> };
export const newClock = (): Clock => ({ u: 0, parts: new Set() });

function setClock(clock: Clock, u: number): void {
  if (clock.u === u) return;
  clock.u = u;
  clock.parts.forEach((tell) => tell(u));
}

// One loop for every icon: all that moves in a frame reaches React together, so the phone draws it once.
type Run = (time: number) => void;
const running = new Set<Run>();
let request = 0;
function frame(time: number): void {
  request = 0;
  running.forEach((run) => run(time));
  if (running.size && !request) request = requestAnimationFrame(frame);
}

/** Plays a clock: after `delay`, `rounds` times 0 to 1 (-1: for ever), ending at 1. Returns how to stop it. */
export function play(clock: Clock, { duration, delay = 0, rounds }: { duration: number; delay?: number; rounds: number }): () => void {
  let start: number | undefined;
  const run: Run = (time) => {
    start ??= time;
    const past = time - start - delay;
    const done = duration > 0 ? past / duration : Infinity;
    if (past >= 0 && ((rounds >= 0 && done >= rounds) || done === Infinity)) {
      running.delete(run);
      return setClock(clock, 1);
    }
    setClock(clock, past < 0 ? 0 : done % 1);
  };
  setClock(clock, 0);
  running.add(run);
  if (!request) request = requestAnimationFrame(frame);
  return () => {
    running.delete(run);
  };
}

/**
 * A react-native-svg shape whose props follow a clock. It draws itself again on each frame, and
 * nothing around it does.
 */
export function Moving({ tag, still, at, clock, children }: { tag: ComponentType<Props>; still: Props; at: (u: number) => Props; clock: Clock; children?: ReactNode }) {
  const [u, setU] = useState(clock.u);
  useEffect(() => {
    clock.parts.add(setU);
    setU(clock.u);
    return () => {
      clock.parts.delete(setU);
    };
  }, [clock]);
  return createElement(tag, { ...still, ...at(u) }, children);
}

/** The value at `u` of frames that go in straight lines from one to the next. */
export function between(times: number[], u: number): (values: number[]) => number {
  let i = 1;
  while (i < times.length - 1 && u > times[i]) i++;
  const from = times[i - 1];
  const part = Math.min(1, Math.max(0, (u - from) / (times[i] - from || 1)));
  return (values) => values[i - 1] + (values[i] - values[i - 1]) * part;
}
