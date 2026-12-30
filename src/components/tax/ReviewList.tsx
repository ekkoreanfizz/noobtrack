import Help from '@/components/tax/Help';
import type { ReviewItem } from '@/taxReview';

/** Leads of the tax review, one under the other. */
export default function ReviewList({ items, short }: { items: ReviewItem[]; /** The explanation goes in a « ? ». */ short?: boolean }) {
  return (
    <div>
      {items.map((it, i) => (
        <div key={it.id} className={`grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-1 py-3 ${i ? 'border-t border-line' : ''} sm:grid-cols-[minmax(0,1fr)_auto]`}>
          <div>
            <div className="font-medium text-ink">{it.kind === 'ok' && <span className="mr-1.5 text-gain" aria-hidden="true">✓</span>}{it.title}{short && <Help text={it.text} />}</div>
            {!short && <div className="num mt-0.5 text-[13px] text-ink-muted">{it.text}</div>}
            {it.caveat && <div className="mt-0.5 text-xs text-ink-muted">{it.caveat}</div>}
          </div>
          {it.gain && (
            <div className="num sm:text-right">
              <div className="text-[17px] font-medium text-ink">{it.gain}</div>
              <div className="max-w-[170px] text-xs text-ink-muted sm:ml-auto">{it.gainNote}</div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
