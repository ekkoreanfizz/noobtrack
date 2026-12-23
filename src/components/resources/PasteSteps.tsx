import type { ReactNode } from 'react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import PasteButton from '@/components/resources/PasteButton';

/** What copying a text brings, then how to do it, step by step; the button is the last step. */
export default function PasteSteps({ title, why, steps, button, how, none, onPaste }: { title: string; why: string; steps: ReactNode[]; button: string; how: string; none: string; onPaste: (text: string) => number }) {
  return (
    <section aria-label={title} className={`${DASH_FRAME} px-5 py-4`}>
      <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">{why}</p>
      <ol className="mt-3 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(220px,100%),1fr))]">
        {[...steps, <PasteButton key="b" label={button} how={how} none={none} onPaste={onPaste} />].map((s, i) => (
          <li key={i} className="flex gap-3 rounded-xl bg-bg-hover/50 px-3.5 py-3 text-[13px] leading-snug text-ink"><span className="num grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand text-[12.5px] font-semibold text-on-brand">{i + 1}</span><div className="min-w-0 flex-1 pt-0.5">{s}</div></li>
        ))}
      </ol>
    </section>
  );
}
