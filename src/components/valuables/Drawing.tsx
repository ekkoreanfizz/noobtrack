import type { ReactNode } from 'react';
import type { Valuable } from '@/types';
import { drawnAs, hueOf, type Shelf } from '@/shelves';
import { qty } from '@/valuables';

type Tint = (light: number, sat?: number) => string;

/** Boxes one behind the other, as many as there are (4 at most). `face`: what is printed on the front one. */
function Boxes({ n, w, h, c, face }: { n: number; w: number; h: number; c: Tint; face: (x: number, y: number) => ReactNode }) {
  return <>{Array.from({ length: Math.min(n, 4) }, (_, k) => Math.min(n, 4) - 1 - k).map((i) => {
    const x = 22 + i * 7, y = 120 - h - i * 6;
    return (
      <g key={i} opacity={i ? 0.75 : 1}>
        <path d={`M${x} ${y}l9-8h${w}l-9 8z`} fill={c(70)} /><path d={`M${x + w} ${y}l9-8v${h}l-9 8z`} fill={c(30)} />
        <rect x={x} y={y} width={w} height={h} rx="2" fill={c(i ? 42 : 47)} />{i === 0 && face(x, y)}
      </g>
    );
  })}</>;
}
/** Flat things fanned out behind the first one (3 at most). */
const fan = (n: number, one: (i: number) => ReactNode) => Array.from({ length: Math.min(n, 3) }, (_, k) => Math.min(n, 3) - 1 - k).map((i) => <g key={i} transform={`translate(${i * 9} 0) rotate(${i * 7} 55 118)`} opacity={i ? 0.8 : 1}>{one(i)}</g>);

const DRAW: Record<Shelf, { w: number; draw: (c: Tint, n: number) => ReactNode }> = {
  Display: { w: 140, draw: (c, n) => <Boxes n={n} w={84} h={62} c={c} face={(x, y) => <><path d={`M${x} ${y + 16}q42 26 84 0v-14a2 2 0 0 0-2-2h-80a2 2 0 0 0-2 2z`} fill={c(62)} /><circle cx={x + 42} cy={y + 38} r="13" fill={c(82)} /><path d={`M${x + 34} ${y + 44}l8-15 8 15z`} fill={c(36)} /></>} /> },
  'Coffret Dresseur': { w: 130, draw: (c, n) => <Boxes n={n} w={66} h={84} c={c} face={(x, y) => <><rect x={x} y={y + 58} width="66" height="26" fill={c(32)} /><path d={`M${x + 33} ${y + 10}l6 14 15 1-12 10 4 15-13-8-13 8 4-15-12-10 15-1z`} fill={c(82)} /><path d={`M${x + 14} ${y + 71}h38`} stroke="#fff" strokeWidth="4" strokeLinecap="round" /></>} /> },
  Coffret: { w: 130, draw: (c, n) => <Boxes n={n} w={74} h={78} c={c} face={(x, y) => <><rect x={x + 9} y={y + 10} width="56" height="42" rx="4" fill={c(86)} /><circle cx={x + 37} cy={y + 31} r="13" fill={c(58)} /><path d={`M${x + 15} ${y + 64}h44`} stroke={c(82)} strokeWidth="5" strokeLinecap="round" /></>} /> },
  Collection: { w: 130, draw: (c, n) => <Boxes n={n} w={78} h={58} c={c} face={(x, y) => <><path d={`M${x + 32} ${y}h14v58h-14z`} fill={c(68)} /><path d={`M${x} ${y + 22}h78v12h-78z`} fill={c(68)} /></>} /> },
  Autre: { w: 130, draw: (_c, n) => <Boxes n={n} w={76} h={60} c={(l) => `hsl(30 32% ${l + 8}%)`} face={(x, y) => <><path d={`M${x + 31} ${y}h14v22l-7-5-7 5z`} fill="#fff6df" /><path d={`M${x + 10} ${y + 47}h26`} stroke="#fff6df" strokeWidth="4" strokeLinecap="round" /></>} /> },
  Boosters: { w: 120, draw: (c, n) => fan(n, () => <><path d="M28 28l4-5 4 5 4-5 4 5 4-5 4 5 4-5 4 5 4-5 4 5 4-5 4 5v86H28z" fill={c(46)} /><path d="M28 36h52M28 107h52" stroke={c(74)} strokeWidth="3" /><circle cx="54" cy="70" r="17" fill={c(82)} /><path d="M44 78l10-19 10 19z" fill={c(34)} /></>) },
  Cartes: { w: 120, draw: (c, n) => fan(n, () => <><rect x="24" y="34" width="60" height="84" rx="6" fill="#f7e7b0" /><rect x="29" y="39" width="50" height="74" rx="3" fill={c(50)} /><rect x="33" y="47" width="42" height="32" rx="2" fill={c(84)} /><circle cx="54" cy="63" r="10" fill={c(40)} /><path d="M35 89h38M35 97h38M35 105h24" stroke={c(80)} strokeWidth="3" strokeLinecap="round" /></>) },
  Montre: { w: 100, draw: (c) => <><path d="M36 6h28l3 34H33zM33 82h34l-3 38H36z" fill={c(28, 30)} /><circle cx="50" cy="61" r="30" fill="#b9bec4" /><circle cx="50" cy="61" r="24" fill={c(24, 45)} /><path d="M50 45v16l11 8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" /><rect x="79" y="56" width="7" height="10" rx="2" fill="#8d949b" /></> },
  Or: { w: 120, draw: (_c, n) => Array.from({ length: Math.min(n, 5) }, (_, i) => <g key={i}><ellipse cx="60" cy={108 - i * 12} rx="40" ry="12" fill="#a87716" /><ellipse cx="60" cy={103 - i * 12} rx="40" ry="12" fill="#f0c674" /><ellipse cx="60" cy={103 - i * 12} rx="29" ry="8" fill="none" stroke="#c9952f" strokeWidth="2" /></g>) },
  Véhicule: { w: 150, draw: (c) => <><path d="M12 104V84q2-9 14-11l18-4 18-20q4-4 11-4h28q7 0 11 5l14 21q13 3 14 14v19z" fill={c(44)} /><path d="M54 69l13-16q3-3 7-3h10v19zM90 50h10q5 0 8 4l9 15H90z" fill="#dfeaf0" /><circle cx="42" cy="104" r="15" fill="#2e2a27" /><circle cx="42" cy="104" r="7" fill="#b9bec4" /><circle cx="111" cy="104" r="15" fill="#2e2a27" /><circle cx="111" cy="104" r="7" fill="#b9bec4" /></> },
  Art: { w: 130, draw: (c) => <><rect x="16" y="26" width="98" height="92" rx="3" fill="#8a6239" /><rect x="25" y="35" width="80" height="74" fill={c(84)} /><circle cx="84" cy="55" r="9" fill="#f0c674" /><path d="M25 95l22-27 18 19 14-12 26 26v8H25z" fill={c(42)} /></> },
};

/** An object as it stands on its shelf: a simple drawing of what it is, stacked when there are several. Decorative. */
export default function Drawing({ v, className = '' }: { v: Pick<Valuable, 'name' | 'category' | 'shelf' | 'quantity'>; className?: string }) {
  const { w, draw } = DRAW[drawnAs(v)], hue = hueOf(v.name);
  return <svg viewBox={`0 0 ${w} 124`} className={`overflow-visible ${className}`} aria-hidden>{draw((l, s = 48) => `hsl(${hue} ${s}% ${l}%)`, qty(v as Valuable))}</svg>;
}
