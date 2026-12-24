import type { ReactNode } from 'react';
import LogoMark from '@/components/LogoMark';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

/** Full page shown before the app: one card in the middle, with the logo. */
export default function Frame({ title, sub, children, wide = false }: { title: string; sub?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <main className="grid min-h-[calc(100vh/var(--ui-zoom,1))] place-items-center bg-bg-base px-4 py-10">
      <div className={`${DASH_FRAME} w-full ${wide ? 'max-w-[520px]' : 'max-w-[420px]'} px-8 py-8`}>
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-[14px] bg-brand"><LogoMark size={31} className="text-on-brand" /></div>
        <h1 className="font-display mt-3.5 text-center text-[22px] font-semibold leading-tight text-ink">{title}</h1>
        {sub && <p className="mt-1.5 text-center text-[13.5px] text-ink-muted">{sub}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}

export const big = 'w-full justify-center rounded-full py-3 text-[14px] font-semibold';
export const outline = `${big} border border-line-strong bg-bg-card text-ink hover:bg-bg-hover disabled:opacity-50`;
