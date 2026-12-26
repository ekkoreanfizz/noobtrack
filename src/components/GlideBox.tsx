import { useRef, type ReactNode } from 'react';
import { useGlide } from '@/useGlide';

/** A list whose lines carry `data-glide={id}`: they go to their new place when `order` (their ids) changes. See useGlide. */
export default function GlideBox({ order, quiet, className = '', children }: { order: string; quiet?: boolean; className?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useGlide(box, order, quiet);
  return <div ref={box} className={`relative ${className}`}>{children}</div>;
}
