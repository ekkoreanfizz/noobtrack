import type { ReactNode } from 'react';

/** A card of the overview: a firmer frame and a light shadow, so that each block stands out from the page. */
export const DASH_FRAME = 'rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.07)]';

export function DashCard({ children, label, className = '' }: { children: ReactNode; label?: string; className?: string }) {
  return <section aria-label={label} className={`${DASH_FRAME} flex flex-col px-5 py-4 sm:px-[22px] ${className}`}>{children}</section>;
}

/** Title of a card, with a line under it to part it from the content. */
export function DashTitle({ title, right }: { title: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b-[1.5px] border-line pb-2.5">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">{title}</h2>
      {right}
    </div>
  );
}
