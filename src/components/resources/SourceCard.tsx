import type { ReactNode } from 'react';

/** One source of the week: what it is, when, and one thing to do with it. */
export default function SourceCard({ icon, label, author, date, fresh, title, action, children }: { icon: ReactNode; label: string; author: string; date: string; fresh: boolean; title: string; action?: { label: string; run: () => void }; children?: ReactNode }) {
  return (
    <section aria-label={label} className="flex min-w-0 flex-col rounded-2xl border-[1.5px] border-line-strong/60 bg-bg-card px-4 py-3.5 shadow-[0_2px_0_rgb(var(--line)),0_6px_16px_rgb(43_33_24/0.07)]">
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand text-on-brand">{icon}</span>
        <div className="min-w-0"><h2 className="flex items-center gap-2 text-[14px] font-semibold text-ink">{label}{fresh && <span className="rounded-full bg-gain/15 px-2 py-px text-xs font-semibold text-gain">nouveau</span>}</h2>
          <p className="truncate text-[12px] text-ink-muted">{author}{date ? ` · ${date}` : ''}</p></div>
      </div>
      <p className="mb-3 mt-2 line-clamp-2 text-[13px] leading-snug text-ink">{title}</p>
      <div className="mt-auto flex flex-wrap items-center gap-2">
        {action && <button type="button" onClick={action.run} className="btn-primary rounded-full px-3.5 py-1 text-[12.5px]">{action.label}</button>}
        {children}
      </div>
    </section>
  );
}
