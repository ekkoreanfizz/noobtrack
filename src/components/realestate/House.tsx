import { useId } from 'react';
import type { RealEstateKind } from '@/types';
import { calm } from '@/motion';

type Shape = 'house' | 'building' | 'land';
const shapeOf = (k: RealEstateKind): Shape => (k === 'Terrain' ? 'land' : k === 'Investissement locatif' || k === 'Local commercial' ? 'building' : 'house');
const OUTLINE: Record<Shape, string> = { house: 'M20 58 70 18l50 40v52H20z', building: 'M34 14h72v96H34z', land: 'M8 92q30-20 62-8t62-10v36H8z' };
const TALL: Record<Shape, number> = { house: 92, building: 96, land: 40 };
const pane = (x: number, y: number) => <rect key={`${x}-${y}`} x={x} y={y} width="13" height="15" rx="2" fill="#fff6df" opacity="0.92" />;

/** A property drawn, green up to the share that is already the user's (0 to 1). */
export default function House({ kind, share, label, className = '' }: { kind: RealEstateKind; share: number; label?: string; className?: string }) {
  const id = useId(), s = shapeOf(kind);
  return (
    <svg viewBox="0 0 140 118" className={className} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      <defs><clipPath id={id}><path d={OUTLINE[s]} /></clipPath></defs>
      <path d={OUTLINE[s]} fill="#d9c9b2" />
      <g clipPath={`url(#${id})`}>
        <rect width="140" height="118" fill="#a3ae6d" style={{ transform: `translateY(${110 - Math.max(0, Math.min(1, share)) * TALL[s]}px)`, transition: calm() ? undefined : 'transform 0.8s cubic-bezier(0.2, 0.8, 0.2, 1)' }} />
      </g>
      {s === 'house' && <>
        {pane(36, 66)}{pane(91, 66)}
        <path d="M60 110V80q10-9 20 0v30z" fill="#4a3222" />
        <path d="M14 62 70 17l56 45" fill="none" stroke="#6b4a32" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      </>}
      {s === 'building' && <>
        {[24, 46, 68].flatMap((y) => [43, 64, 85].map((x) => pane(x, y)))}
        <path d="M61 110V92h18v18z" fill="#4a3222" /><path d="M30 12h80v7H30z" fill="#6b4a32" />
      </>}
      {s === 'land' && <>
        <path d="M38 92V64h5v28zM99 88V58h5v30z" fill="#6b4a32" />
        <circle cx="40" cy="54" r="17" fill="#8a965a" /><circle cx="101" cy="47" r="19" fill="#77834a" />
      </>}
      <path d="M4 111h132" stroke="#946b46" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
