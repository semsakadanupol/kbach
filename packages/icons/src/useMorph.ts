import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Morph, type Look } from './morph';
import type { IconNode } from './drawing';

type Options = {
  on: boolean;
  id: string;
  /** How long a change takes, in ms. The morph's own choice without one. */
  duration: number | undefined;
  /** The phone asks for less motion: change at once. */
  reduced: boolean;
};

/** `morph` on a phone: what to draw instead of the icon while it changes from one look to another. Null when it's still. */
export function useMorph({ name, variant, tone }: Look, { on, id, duration: wanted, reduced }: Options): IconNode[] | null {
  const [drawing, setDrawing] = useState<IconNode[] | null>(null);
  const change = useRef<{ morph: Morph; progress: number; request: number } | null>(null);

  // A layout effect runs before the new icon is on screen, so it doesn't flash first.
  useLayoutEffect(() => {
    if (!on) {
      if (change.current) cancelAnimationFrame(change.current.request);
      change.current = null;
      setDrawing(null);
      return;
    }

    const look = { name, variant, tone };
    const current = (change.current ??= { morph: new Morph(id, look, true), progress: 1, request: 0 });
    const hasChanged = current.morph.change(look, current.progress);
    if (!hasChanged && current.progress < 1) return; // already on its way there

    cancelAnimationFrame(current.request);
    current.progress = 1;
    const duration = wanted ?? current.morph.duration;
    if (!hasChanged || reduced || !(duration > 0)) {
      setDrawing(null);
      return;
    }

    let start: number | undefined;
    const nextFrame = (now: number) => {
      start ??= now;
      current.progress = Math.min(1, (now - start) / duration);
      if (current.progress >= 1) {
        setDrawing(null);
        return;
      }
      setDrawing(current.morph.at(current.progress));
      current.request = requestAnimationFrame(nextFrame);
    };
    current.progress = 0;
    setDrawing(current.morph.at(0));
    current.request = requestAnimationFrame(nextFrame);
  }, [on, name, variant, tone]);

  useEffect(
    () => () => {
      if (change.current) cancelAnimationFrame(change.current.request);
    },
    [],
  );
  return drawing;
}
