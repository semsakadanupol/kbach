import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { clsx } from '@kbach/react';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Calls back once, when the element first scrolls into view (at once without IntersectionObserver). */
function useSeen<T extends Element>(): [RefObject<T | null>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      // The area reaches far above the window: content the page jumped past (End,
      // a #link) counts as seen too, or it would be blank on the way back up.
      { rootMargin: '100000px 0px -8% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen];
}

/**
 * Rises in as it scrolls into view (motion.css [data-reveal]). The delay staggers a
 * row of cards. A wrapper of its own, so it never fights the transform of
 * a card's hover lift inside it.
 */
export function Reveal({ children, delay = 0, className }: { children: ReactNode; delay?: number; className?: string }) {
  const [ref, seen] = useSeen<HTMLDivElement>();
  return (
    // data attributes, not classes: they're plain CSS (motion.css), not Kbach classes
    <div ref={ref} data-reveal="" data-in={seen ? '' : undefined} style={delay ? { transitionDelay: delay + 'ms' } : undefined} className={className}>
      {children}
    </div>
  );
}

/** Counts up to the value when it scrolls into view (straight to it for readers who ask for less motion). */
export function CountUp({ value, className }: { value: number; className?: string }) {
  const [ref, seen] = useSeen<HTMLSpanElement>();
  // 0 until it's seen (it's only ever seen counting up), the number itself for less motion
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  useEffect(() => {
    if (!seen) return;
    if (reducedMotion() || value === 0) {
      setShown(value);
      return;
    }
    const start = performance.now();
    const length = 1100;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / length);
      // ease out: quick at first, settling at the end
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [seen, value]);
  return (
    <span ref={ref} className={clsx('tabular-nums', className)}>
      {shown}
    </span>
  );
}
