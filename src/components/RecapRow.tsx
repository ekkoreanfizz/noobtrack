import Unfold from '@/components/Unfold';
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { TwoLines } from '@/recapText';

const ago = (iso: string) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `il y a ${m} min` : m < 48 * 60 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`;
};

/** Two lines (the reason, then company or market), with the day's articles folded under « Voir les articles ». */
export default function RecapRow({ t, right, title }: { t: TwoLines; right?: React.ReactNode; title?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p title={title} className="text-[14px] font-medium text-ink">{t.headline}</p>
          {t.detail && <p className="mt-0.5 text-[13px] text-ink-muted">{t.detail}</p>}
        </div>
        {right}
      </div>
      {t.articles.length > 0 && (
        <>
          <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
            {open ? 'Masquer' : 'Voir'} {t.articles.length > 1 ? `les ${t.articles.length} articles` : 'l’article'} <ChevronDown size={12} className={open ? 'rotate-180' : ''} />
          </button>
          <Unfold open={open}>
            <ul className="mt-1 space-y-0.5">
              {t.articles.map((a) => (
                <li key={a.link}><a href={a.link} target="_blank" rel="noreferrer" title="Ouvrir l’article" className="block truncate text-[12px] text-ink-muted hover:text-ink hover:underline">
                  « {a.title} » <span className="text-ink-faint">· {a.publisher} · {ago(a.time)}</span></a></li>
              ))}
            </ul>
          </Unfold>
        </>
      )}
    </div>
  );
}
