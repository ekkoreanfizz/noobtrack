import { useLayoutEffect, useRef } from 'react';
import { leaveSoftly } from '@/motion';

/** For a window or a message shown only while it is mounted: it fades out when it goes. */
export function useSoftExit<T extends HTMLElement>(slide?: number) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => { const el = ref.current; return () => leaveSoftly(el, slide); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}
