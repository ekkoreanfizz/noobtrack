import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { eur0, fr } from '@/format';
import { buildRecap, explainLine, moodOf, TAG_LABEL, type DayQuote, type MarketIndex } from '@/recap';
import { getDaily } from '@/useDaily';

type News = { title: string; publisher: string; link: string; time: string };
interface Loaded { at: number; sig: string; daily: Map<string, DayQuote>; indices: MarketIndex[]; news: Record<string, News[]> }
let cache: Loaded | null = null;
const FRESH = 10 * 60 * 1000;
const CHIPS = ['cac', 'stoxx', 'sp', 'nasdaq', 'gold', 'eurusd'];
const HIDE_KEY = 'noobtrack-recap-ferme';

const post = async (url: string, body: unknown) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};
const pct = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${fr(Math.abs(v), d)}\u00a0%`;
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${eur0(Math.abs(v))}`;
const tone = (v: number) => (v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink-muted');
const ago = (iso: string) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 60 ? `il y a ${m} min` : m < 48 * 60 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`;
};
function sessionText(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso), now = new Date();
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0');
  if (d.toDateString() === now.toDateString()) return `Aujourd’hui · cours de ${time}`;
  return `Dernière séance : ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} (marchés fermés depuis)`;
}

/** "Récap du jour" on the overview: the day of the lines, the market's mood and why the biggest lines moved. */
export default function DailyRecap({ state }: { state: AppState }) {
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const sig = positions.map((p) => `${p.envelopeId}|${p.ticker}`).sort().join(',');
  const [data, setData] = useState<Loaded | null>(cache && cache.sig === sig ? cache : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDE_KEY) === '1'; } catch { return false; } });

  const load = async (force = false) => {
    if (!positions.length) return;
    if (!force && cache && cache.sig === sig && Date.now() - cache.at < FRESH) { setData(cache); return; }
    setBusy(true); setError(false);
    try {
      const [daily, m] = await Promise.all([getDaily(state, force), post('/api/marche', {}).catch(() => ({ indices: [] }))]);
      const indices: MarketIndex[] = Array.isArray(m?.indices) ? m.indices : [];
      const top = buildRecap(positions, state.holdings, daily, indices).lines.slice(0, 3).filter((l) => l.symbol && !l.fund);
      const n = top.length ? await post('/api/actus', { items: top.map((l) => ({ key: l.key, symbol: l.symbol, name: l.name })) }).catch(() => ({ news: {} })) : { news: {} };
      cache = { at: Date.now(), sig, daily, indices, news: n?.news ?? {} };
      if (!daily.size && !indices.some((i) => typeof i.changePercent === 'number')) setError(true);
      setData(cache);
      setOpen((o) => o ?? top[0]?.key ?? null);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!hidden) void load(); }, [sig, hidden]);

  if (!positions.length) return null;
  const toggleHidden = () => { const v = !hidden; setHidden(v); try { localStorage.setItem(HIDE_KEY, v ? '1' : '0'); } catch { /* not kept */ } };
  const recap = data ? buildRecap(positions, state.holdings, data.daily, data.indices) : null;
  const idx = (id: string) => data?.indices.find((i) => i.id === id);
  const cac = idx('cac');
  const mood = moodOf(idx('vix')?.price ?? null);
  const moodCls = { ok: 'bg-gain/15 text-gain', mid: 'bg-bg-hover text-ink', warn: 'bg-warn-bg text-accent-amber', bad: 'bg-accent-red/15 text-accent-red' };
  const top = recap?.lines.slice(0, 3) ?? [];
  // Articles of the day: the 24 hours before the last price (a weekend keeps those of Friday's session).
  const cutoff = new Date(new Date(recap?.session ?? Date.now()).getTime() - 24 * 3600 * 1000).toISOString();

  return (
    <section aria-label="Récap du jour" className="rounded-xl border border-line bg-bg-card px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <button onClick={toggleHidden} aria-expanded={!hidden} className="flex items-center gap-1.5 text-[15px] font-semibold text-ink" title={hidden ? 'Afficher le récap' : 'Replier le récap'}>
            Récap du jour <ChevronDown size={15} className={`text-ink-muted transition ${hidden ? '-rotate-90' : ''}`} />
          </button>
          {!hidden && <div className="text-xs text-ink-muted">{busy && !recap ? 'Lecture des cours…' : sessionText(recap?.session ?? cac?.marketTime ?? null)}</div>}
        </div>
        {!hidden && recap && recap.covered > 0 && (
          <div className="text-right">
            <div className={`font-display num text-[22px] font-semibold ${tone(recap.dayEur)}`}>{signed(recap.dayEur)} <span className="text-sm">({pct(recap.dayPct, 2)})</span></div>
            <div className="num text-xs text-ink-muted">tes placements sur la séance{cac?.changePercent != null ? ` · CAC 40 ${pct(cac.changePercent)}` : ''}</div>
          </div>
        )}
      </div>
      {!hidden && (
        <>
          {error && !busy && <p className="mt-3 text-[13px] text-ink-muted">Les cours n’ont pas pu être lus (connexion ou site de cotation indisponible). <button onClick={() => void load(true)} className="font-semibold text-brand hover:underline">Réessayer</button></p>}
          {data && (
            <>
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-muted">
                {mood && <>Ambiance du marché : <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${moodCls[mood.tone]}`}>{mood.label}</span><span className="text-ink-faint">· {mood.hint}</span></>}
                <button onClick={() => void load(true)} disabled={busy} title="Relire les cours et les actualités" className="ml-auto inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink">
                  <RefreshCw size={12} className={busy ? 'animate-spin' : ''} /> Mettre à jour
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {CHIPS.map((id) => idx(id)).filter((i): i is MarketIndex => !!i && typeof i.changePercent === 'number').map((i) => (
                  <div key={i.id} className="min-w-[96px] rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink-muted" title={i.id === 'gold' ? 'Cours de l’or en dollars' : undefined}>
                    {i.label}
                    <div className={`num text-[13px] font-semibold ${i.id === 'eurusd' ? 'text-ink' : tone(i.changePercent!)}`}>
                      {i.id === 'eurusd' && i.price ? <>{fr(i.price, 3)} <span className={`text-[11px] ${tone(i.changePercent!)}`}>{pct(i.changePercent!)}</span></> : pct(i.changePercent!)}
                    </div>
                  </div>
                ))}
              </div>
              {top.length > 0 ? (
                <div className="mt-4">
                  <div className="text-[13px] font-semibold text-ink">Ce qui a fait bouger ta journée</div>
                  {top.map((l) => {
                    const isOpen = open === l.key;
                    const ex = explainLine(l, data.news[l.key] ?? [], cutoff);
                    const news = ex.list;
                    return (
                      <div key={l.key} className="border-t border-line-soft py-2.5 first:mt-1.5">
                        <button onClick={() => setOpen(isOpen ? null : l.key)} aria-expanded={isOpen} className="flex w-full items-center justify-between gap-3 text-left">
                          <span className="min-w-0 text-[13.5px] text-ink"><span className="truncate">{l.name}</span>{ex.kind && ex.kind !== 'pas d’article aujourd’hui' ? <span className="ml-2 whitespace-nowrap rounded-full bg-warn-bg px-2 py-0.5 text-[11px] text-accent-amber" title="Type de nouvelle repéré dans les titres du jour">{ex.kind}</span>
                            : l.tag && <span className="ml-2 whitespace-nowrap rounded-full bg-bg-hover px-2 py-0.5 text-[11px] text-ink-muted">{l.fund || ex.kind === null ? TAG_LABEL[l.tag] : `${TAG_LABEL[l.tag]} · pas d’article aujourd’hui`}</span>}</span>
                          <span className={`num whitespace-nowrap text-[13.5px] font-semibold ${tone(l.pct)}`}>{pct(l.pct)} · {signed(l.dayEur)}</span>
                        </button>
                        {isOpen && (
                          <div className="mt-2 text-[13px] leading-relaxed text-ink-muted">
                            {ex.text}
                            {news.map((n) => (
                              <a key={n.link} href={n.link} target="_blank" rel="noreferrer" className="mt-1.5 block text-[12.5px] text-ink hover:underline">
                                « {n.title} » <span className="text-ink-faint">· {n.publisher ? `${n.publisher} · ` : ''}{ago(n.time)}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : !busy && <p className="mt-3 text-[13px] text-ink-muted">Pas encore de mouvement lu pour tes lignes aujourd’hui.</p>}
              <p className="mt-2.5 text-[11.5px] text-ink-faint">Synthèse assemblée par l’appli à partir des chiffres du jour et des titres d’actualité du jour (Google Actualités, Yahoo Finance) : à vérifier dans les articles. Ni avis ni conseil.</p>
            </>
          )}
        </>
      )}
    </section>
  );
}
