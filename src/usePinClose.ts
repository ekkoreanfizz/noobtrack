import { useCallback, useEffect, useRef } from 'react';

/**
 * A pinned bubble closes by itself once the mouse has left both what opened it and the bubble.
 * The short delay (`soon`) leaves the time to reach the bubble, which cancels it (`keep`).
 */
export function usePinClose(close: () => void) {
  const timer = useRef<number>();
  const keep = useCallback(() => { window.clearTimeout(timer.current); timer.current = undefined; }, []);
  const soon = () => { keep(); timer.current = window.setTimeout(close, 250); };
  useEffect(() => keep, [keep]);
  return { keep, soon };
}
