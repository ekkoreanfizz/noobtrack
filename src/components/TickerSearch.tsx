import { said } from '@/said';
import { useEffect, useRef, useState } from 'react';
import { Search, Loader2 } from 'lucide-react';

export interface PickedSecurity {
  symbol: string;
  name: string;
  type?: 'Action' | 'ETF' | 'Fonds';
  isin?: string;
  exchange?: string;
  /** Yahoo's sector of a share, in English. */
  sector?: string;
}

interface Result extends PickedSecurity { held?: boolean }

const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{9}\d$/;

/** One field for name, ticker or ISIN: shows held lines first, then market results. */
export default function TickerSearch({ held, onPick, autoFocus, onText, narrow, recent = [] }: {
  held: { ticker: string; name: string; isin?: string; type?: string }[];
  onPick: (s: PickedSecurity) => void;
  autoFocus?: boolean;
  /** What is being typed, to filter a list below. */
  onText?: (v: string) => void;
  /** In the column of titles: short hint, and the last searches offered under the empty field. */
  narrow?: boolean; recent?: PickedSecurity[];
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [remote, setRemote] = useState<Result[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const timer = useRef<number>();

  const needle = q.trim().toLowerCase();
  const local: Result[] = needle.length >= 1
    ? held.filter((h) => h.name.toLowerCase().includes(needle) || h.ticker.toLowerCase().includes(needle) || (h.isin ?? '').toLowerCase() === needle)
      .map((h) => ({ symbol: h.ticker, name: h.name, isin: h.isin, type: (h.type as Result['type']) ?? undefined, held: true }))
    : [];
  const results: Result[] = narrow && !needle ? recent : [...local, ...remote.filter((r) => !local.some((l) => l.symbol === r.symbol))].slice(0, 8);

  useEffect(() => {
    window.clearTimeout(timer.current);
    if (needle.length < 2) { setRemote([]); setError(null); return; }
    timer.current = window.setTimeout(async () => {
      setLoading(true);
      try {
        const resp = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: q.trim() }) });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json?.error ?? 'recherche indisponible');
        const isin = ISIN_RE.test(q.trim().toUpperCase()) ? q.trim().toUpperCase() : undefined;
        setRemote((json.results as Result[]).map((r) => ({ ...r, isin })));
        setError(null);
      } catch (e) {
        setRemote([]);
        setError(said(e, 'recherche indisponible'));
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => window.clearTimeout(timer.current);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (r: Result) => {
    onPick(r);
    setQ(''); onText?.('');
    setOpen(false);
  };

  return (
    <div className="relative">
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
        <input
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => { setQ(e.target.value); onText?.(e.target.value); setOpen(true); setActive(0); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active]); }
          }}
          placeholder={narrow ? 'Chercher un titre' : 'Nom, ticker ou ISIN (ex. Veolia, VIE.PA, FR0000124141)'}
          className="input-base w-full pl-9 pr-9"
          aria-label="Rechercher un titre"
          role="combobox"
          aria-expanded={open && results.length > 0}
        />
        {loading && <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-ink-muted" />}
      </div>
      {open && (needle.length >= 1 || (narrow && recent.length > 0)) && (results.length > 0 || error || (!loading && needle.length >= 2)) && (
        <div role="listbox" className={`absolute z-20 mt-1 overflow-hidden rounded-lg border border-line bg-bg-card shadow-xl ${narrow ? 'w-[420px]' : 'w-full'}`}>
          {narrow && !needle && <p className="px-3 pb-1 pt-2 text-[12.5px] text-ink-muted">Dernières recherches</p>}
          {results.map((r, i) => (
            <button
              key={r.symbol + (r.held ? '-held' : '')}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(r); }}
              onMouseEnter={() => setActive(i)}
              className={`flex w-full items-center justify-between gap-3 border-b border-line px-3 py-2 text-left last:border-0 ${i === active ? 'bg-bg-hover' : ''}`}
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink">{r.name}</span>
                <span className="block truncate text-xs text-ink-muted">{[r.symbol, r.isin, r.exchange, r.type].filter(Boolean).join(' · ')}</span>
              </span>
              {r.held && <span className="shrink-0 rounded-full bg-bg-hover px-2 py-0.5 text-[11px] font-medium text-brand">déjà détenu</span>}
            </button>
          ))}
          {results.length === 0 && !loading && (
            <div className="px-3 py-2 text-sm text-ink-muted">
              {error ? `Recherche indisponible (${error}). Saisis le ticker à la main ci-dessous.` : 'Aucun résultat. Essaie le ticker ou l’ISIN, ou saisis-le à la main ci-dessous.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
