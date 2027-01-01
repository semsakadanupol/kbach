// Moves the parts of an icon on a phone, without Animated: see AGENTS.md for why.
import { createElement, useEffect, useState, type ComponentType, type ReactNode } from 'react';

type Props = Record<string, unknown>;
type FrameCallback = (now: number) => void;

/** How far an icon's round is, from 0 to 1, and the parts that follow it. */
export type Clock = { time: number; followers: Set<(time: number) => void> };

export function newClock(): Clock {
  return { time: 0, followers: new Set() };
}

function setClock(clock: Clock, time: number): void {
  if (clock.time === time) return;
  clock.time = time;
  clock.followers.forEach((follow) => follow(time));
}

// One frame loop for all icons. What moves in a frame reaches React together, and is drawn once.
const playing = new Set<FrameCallback>();
let frameRequest = 0;

function requestFrame(): void {
  if (playing.size > 0 && !frameRequest) frameRequest = requestAnimationFrame(runFrame);
}

function runFrame(now: number): void {
  frameRequest = 0;
  playing.forEach((play) => play(now));
  requestFrame();
}

/** Runs a clock from 0 to 1, `rounds` times (Infinity for ever), and leaves it at 1. Returns a function that stops it. */
export function play(clock: Clock, { duration, delay = 0, rounds }: { duration: number; delay?: number; rounds: number }): () => void {
  let start: number | undefined;
  const onFrame: FrameCallback = (now) => {
    start ??= now;
    const elapsed = now - start - delay;
    if (elapsed < 0) return setClock(clock, 0);

    const roundsDone = duration > 0 ? elapsed / duration : Infinity;
    if (roundsDone >= rounds) {
      playing.delete(onFrame);
      return setClock(clock, 1);
    }
    setClock(clock, roundsDone % 1);
  };

  setClock(clock, 0);
  playing.add(onFrame);
  requestFrame();
  return () => {
    playing.delete(onFrame);
  };
}

type MovingProps = {
  tag: ComponentType<Props>;
  still: Props;
  /** The props that change, at a moment of the round. */
  propsAt: (time: number) => Props;
  clock: Clock;
  children?: ReactNode;
};

/** A react-native-svg shape that follows a clock. Only it renders on each frame, not the icon around it. */
export function Moving({ tag, still, propsAt, clock, children }: MovingProps) {
  const [time, setTime] = useState(clock.time);
  useEffect(() => {
    clock.followers.add(setTime);
    setTime(clock.time); // it may have moved since the first render
    return () => {
      clock.followers.delete(setTime);
    };
  }, [clock]);
  return createElement(tag, { ...still, ...propsAt(time) }, children);
}

/** Reads values given at some `times`, at a time between two of them, in a straight line. */
export function between(times: number[], time: number): (values: number[]) => number {
  let next = 1;
  while (next < times.length - 1 && time > times[next]) next++;
  const previous = next - 1;
  const gap = times[next] - times[previous] || 1;
  const progress = Math.min(1, Math.max(0, (time - times[previous]) / gap));
  return (values) => values[previous] + (values[next] - values[previous]) * progress;
}
