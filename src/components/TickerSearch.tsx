import { said } from '@/said';
import { useEffect, useRef, useState } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { findScpi, scpiTicker } from '@/scpi';

export interface PickedSecurity {
  symbol: string;
  name: string;
  type?: 'Action' | 'ETF' | 'Fonds' | 'SCPI';
  isin?: string;
  exchange?: string;
  /** Yahoo's sector of a share, in English. */
  sector?: string;
}

interface Result extends PickedSecurity { held?: boolean; manager?: string }

const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{9}\d$/;

/** One field for name, ticker or ISIN: shows held lines first, then market results. */
export default function TickerSearch({ held, onPick, autoFocus, onText, narrow, recent = [], scpi, fundsOnly, placeholder }: {
  held: { ticker: string; name: string; isin?: string; type?: string }[];
  onPick: (s: PickedSecurity) => void;
  autoFocus?: boolean;
  /** What is being typed, to filter a list below. */
  onText?: (v: string) => void;
  /** In the column of titles: short hint, and the last searches offered under the empty field. */
  narrow?: boolean; recent?: PickedSecurity[];
  /** Also offers the SCPI (never on Yahoo), and adding one that is not in the list. */
  scpi?: boolean;
  /** Only funds: no shares nor ETF. */
  fundsOnly?: boolean; placeholder?: string;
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
  const estate: Result[] = scpi ? findScpi(q).map((s) => ({ symbol: scpiTicker(s), name: s.name, isin: s.isin, type: 'SCPI' as const, manager: s.manager })) : [];
  const fresh = (list: Result[]) => list.filter((r) => !local.some((l) => l.symbol === r.symbol));
  const results: Result[] = narrow && !needle ? recent : [...[...local, ...fresh(remote)].slice(0, 8), ...fresh(estate)];
  /** Nothing found: what was typed can still be added as an SCPI. */
  const own: Result | null = scpi && needle.length >= 2 && !loading && !results.length ? (() => {
    const code = q.trim().toUpperCase(), isin = ISIN_RE.test(code) ? code : undefined, name = isin ? '' : q.trim().replace(/^scpi\s+/i, '');
    return { symbol: scpiTicker({ name, isin }), name, isin, type: 'SCPI' as const };
  })() : null;

  useEffect(() => {
    window.clearTimeout(timer.current);
    if (needle.length < 2) { setRemote([]); setError(null); return; }
    timer.current = window.setTimeout(async () => {
      setLoading(true);
      try {
        const resp = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: q.trim(), ...(fundsOnly ? { funds: true } : {}) }) });
        const json = await resp.json();
        if (!resp.ok) throw new Error(json?.error ?? 'recherche indisponible');
        const isin = ISIN_RE.test(q.trim().toUpperCase()) ? q.trim().toUpperCase() : undefined;
        setRemote((json.results as Result[]).filter((r) => !fundsOnly || r.type === 'Fonds').map((r) => ({ ...r, isin })));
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
            else if (e.key === 'Enter' && own) { e.preventDefault(); pick(own); }
          }}
          placeholder={placeholder ?? (narrow ? 'Chercher un titre' : scpi ? 'Nom, ticker ou ISIN (ex. Veolia, Iroko Zen, FR0000124141)' : 'Nom, ticker ou ISIN (ex. Veolia, VIE.PA, FR0000124141)')}
          className="input-base w-full pl-9 pr-9"
          aria-label={fundsOnly ? 'Chercher un fonds' : 'Rechercher un titre'}
          role="combobox"
          aria-expanded={open && results.length > 0}
        />
        {loading && <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-ink-muted" />}
      </div>
      {open && (needle.length >= 1 || (narrow && recent.length > 0)) && (results.length > 0 || error || (!loading && needle.length >= 2)) && (
        <div role="listbox" className={`absolute z-20 mt-1 max-h-[340px] overflow-y-auto rounded-lg border border-line bg-bg-card shadow-xl ${narrow ? 'w-[420px]' : 'w-full'}`}>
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
                <span className="block truncate text-xs text-ink-muted">{(r.type === 'SCPI' ? ['SCPI', r.manager, r.isin] : fundsOnly ? [r.isin, r.type] : [r.symbol, r.isin, r.exchange, r.type]).filter(Boolean).join(' · ')}</span>
              </span>
              {r.held && <span className="shrink-0 rounded-full bg-bg-hover px-2 py-0.5 text-[11px] font-medium text-brand">déjà détenu</span>}
            </button>
          ))}
          {own && (
            <button type="button" onMouseDown={(e) => { e.preventDefault(); pick(own); }} className="block w-full border-b border-line px-3 py-2 text-left hover:bg-bg-hover">
              <span className="block text-sm font-medium text-brand">Ajouter la SCPI « {own.name || own.isin} »</span>
              <span className="block text-xs text-ink-muted">Elle n’est pas dans la liste : tu saisis toi-même la valeur de la part.</span>
            </button>
          )}
          {results.length === 0 && !loading && (!own || error) && (
            <div className="px-3 py-2 text-sm text-ink-muted">
              {error ? `Recherche indisponible (${error}). Saisis le ticker à la main ci-dessous.` : fundsOnly ? 'Aucun fonds trouvé. Recopie son nom et sa valeur ci-dessous.' : 'Aucun résultat. Essaie le ticker ou l’ISIN, ou saisis-le à la main ci-dessous.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
