import { useEffect } from 'react';

/**
 * Scrolls the page smoothly at `pxPerSecond` while `active`, driven by requestAnimationFrame.
 * The position is kept as a float (browsers round scrollTo), and a manual scroll by the reader
 * is picked up instead of fought. At the end of the page `onEnd` is called once.
 */
export function useAutoScroll(active: boolean, pxPerSecond: number, onEnd: () => void) {
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let last = performance.now();
    let y = window.scrollY;
    let set = y;
    const tick = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;
      if (Math.abs(window.scrollY - set) > 2) y = window.scrollY; // the reader scrolled
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      if (y >= maxY - 1) {
        onEnd();
        return;
      }
      y = Math.min(maxY, y + (pxPerSecond * dt) / 1000);
      window.scrollTo(0, y);
      set = window.scrollY;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active, pxPerSecond, onEnd]);
}
