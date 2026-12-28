import { useIndices } from '@/useIndices';
import { useChosenIndices } from '@/useChosenIndices';
import Loading from '@/components/Loading';
import Unfold from '@/components/Unfold';
import { store } from '@/store';
import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import type { AppState } from '@/types';
import { computePositions } from '@/positions';
import { FIRST, eur0, fr } from '@/format';
import { buildRecap, moodOf, TAG_LABEL, type DayQuote, type MarketIndex } from '@/recap';
import { indexTwo, INDEX_QUERY, lineTwo } from '@/recapText';
import RecapRow from '@/components/RecapRow';
import { getDaily } from '@/useDaily';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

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
function sessionText(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso), now = new Date();
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0');
  if (d.toDateString() === now.toDateString()) return `Aujourd’hui · cours de ${time}`;
  return `Dernière séance : ${d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(...FIRST)} (marchés fermés depuis)`;
}

/** Last moves read (for the overview's short card). */
export const recapCache = () => cache;

/**
 * "La séance" of Actualité du marché: the day of the lines, the market's mood and why the biggest lines moved.
 * `page`: all the lines (the others under « + N autres lignes »), read again every 15 minutes.
 */
export default function DailyRecap({ state, page = false, bare = false, pickedIndex = null }: {
  state: AppState; page?: boolean;
  /** Under the band of « Marché du jour »: the band already shows the day's gain, the mood and the indices; only the lines here, and why the index picked in the band moves. */
  bare?: boolean; pickedIndex?: string | null;
}) {
  const positions = useMemo(() => computePositions(state).filter((p) => p.qty > 0), [state]);
  const sig = positions.map((p) => `${p.envelopeId}|${p.ticker}`).sort().join(',');
  const [data, setData] = useState<Loaded | null>(cache && cache.sig === sig ? cache : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const bandIndices = useIndices(useChosenIndices());
  const [idxNews, setIdxNews] = useState<Record<string, News[] | 'loading'>>({});
  const [hiddenSaved, setHidden] = useState(() => { try { return store.getItem(HIDE_KEY) === '1'; } catch { return false; } });
  const hidden = !page && hiddenSaved;
  const [more, setMore] = useState(false);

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
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (!hidden) void load(); }, [sig, hidden]);
  useEffect(() => {
    if (!page) return;
    const t = window.setInterval(() => { if (document.visibilityState === 'visible') void load(true); }, 15 * 60 * 1000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, sig]);

  const pick = (id: string) => {
    const next = !id || picked === id ? null : id;
    setPicked(next);
    const q = next ? INDEX_QUERY[next] : undefined;
    if (!next || !q || idxNews[next]) return;
    setIdxNews((m) => ({ ...m, [next]: 'loading' }));
    post('/api/actus', { items: [{ key: next, symbol: q.symbol, name: q.q }] })
      .then((r) => setIdxNews((m) => ({ ...m, [next]: Array.isArray(r?.news?.[next]) ? r.news[next] : [] })))
      .catch(() => setIdxNews((m) => ({ ...m, [next]: [] })));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (bare && (pickedIndex ?? null) !== picked) pick(pickedIndex ?? picked ?? ''); }, [bare, pickedIndex]);

  if (!positions.length) return null;
  const toggleHidden = () => { const v = !hiddenSaved; setHidden(v); try { store.setItem(HIDE_KEY, v ? '1' : '0'); } catch { /* not kept */ } };
  const recap = data ? buildRecap(positions, state.holdings, data.daily, data.indices) : null;
  // An index added to the band after this card was read is known by the band only.
  const idx = (id: string) => data?.indices.find((i) => i.id === id) ?? bandIndices?.find((i) => i.id === id);
  const cac = idx('cac');
  const mood = moodOf(idx('vix')?.price ?? null);
  const moodCls = { ok: 'bg-gain/15 text-gain', mid: 'bg-bg-hover text-ink', warn: 'bg-warn-bg text-accent-amber', bad: 'bg-accent-red/15 text-accent-red' };
  const top = recap?.lines.slice(0, 3) ?? [];
  const rest = page ? recap?.lines.slice(3) ?? [] : [];
  const chips = CHIPS.map((id) => idx(id)).filter((i): i is MarketIndex => !!i && typeof i.changePercent === 'number');
  // Articles of the day: the 24 hours before the last price (a weekend keeps those of Friday's session).
  const cutoff = new Date(new Date(recap?.session ?? Date.now()).getTime() - 24 * 3600 * 1000).toISOString();

  return (
    <section aria-label={page ? 'Tes lignes aujourd’hui' : 'Récap du jour'} className={bare ? `${DASH_FRAME} px-5 py-4 sm:px-6` : 'rounded-xl border border-line bg-bg-card px-5 py-4 sm:px-6'}>
      {!bare && <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {page ? <h2 className="text-[15px] font-semibold text-ink">La séance</h2> : (
          <button onClick={toggleHidden} aria-expanded={!hidden} className="flex items-center gap-1.5 text-[15px] font-semibold text-ink" title={hidden ? 'Afficher le récap' : 'Replier le récap'}>
            Récap du jour <ChevronDown size={15} className={`text-ink-muted transition ${hidden ? '-rotate-90' : ''}`} />
          </button>
          )}
          {!hidden && <div className="text-xs text-ink-muted">{busy && !recap ? 'Lecture des cours…' : sessionText(recap?.session ?? cac?.marketTime ?? null)}</div>}
        </div>
        {!hidden && recap && recap.covered > 0 && (
          <div className="text-right">
            <div className={`font-display num text-[22px] font-semibold ${tone(recap.dayEur)}`}>{signed(recap.dayEur)} <span className="text-sm">({pct(recap.dayPct, 2)})</span></div>
            <div className="num text-xs text-ink-muted">tes placements sur la séance{cac?.changePercent != null ? ` · CAC 40 ${pct(cac.changePercent)}` : ''}</div>
          </div>
        )}
      </div>}
      {!hidden && (
        <>
          {error && !busy && <p className="mt-3 text-[13px] text-ink-muted">Les cours n’ont pas pu être lus (connexion ou site de cotation indisponible). <button onClick={() => void load(true)} className="font-semibold text-brand hover:underline">Réessayer</button></p>}
          {bare && !data && busy && <><h2 className="border-b-[1.5px] border-line pb-2 text-[15px] font-semibold text-ink">Tes lignes aujourd’hui</h2><Loading text="Lecture des cours…" className="mt-3" /></>}
          {data && (
            <>
              {bare ? null : !mood && !chips.length ? (
                <p className="mt-3 text-[13px] text-ink-muted">Les indices (CAC 40, S&P 500…) n’ont pas pu être lus pour l’instant. <button onClick={() => void load(true)} disabled={busy} className="font-semibold text-brand hover:underline">Réessayer</button></p>
              ) : (
              <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-ink-muted">
                {mood && <>Ambiance du marché : <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${moodCls[mood.tone]}`}>{mood.label}</span><span className="text-ink-faint">· {mood.hint}</span></>}
                <button onClick={() => void load(true)} disabled={busy} title="Relire les cours et les actualités" className="ml-auto inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink">
                  <RefreshCw size={12} className={busy ? 'animate-spin' : ''} /> Mettre à jour
                </button>
              </div>
              )}
              {!bare && <div className="mt-2 flex flex-wrap gap-2">
                {chips.map((i) => {
                  const can = !!INDEX_QUERY[i.id];
                  const on = picked === i.id;
                  return (
                    <button key={i.id} type="button" disabled={!can} onClick={() => pick(i.id)} aria-pressed={on}
                      title={can ? `Pourquoi ${i.label} bouge aujourd’hui` : i.id === 'gold' ? 'Cours de l’or en dollars' : undefined}
                      className={`min-w-[96px] rounded-lg border px-2.5 py-1.5 text-left text-xs text-ink-muted ${on ? 'border-2 border-brand bg-bg-hover' : 'border-line'} ${can ? 'cursor-pointer hover:border-line-strong' : 'cursor-default'}`}>
                      {i.label}
                      <div className={`num text-[13px] font-semibold ${i.id === 'eurusd' ? 'text-ink' : tone(i.changePercent!)}`}>
                        {i.id === 'eurusd' && i.price ? <>{fr(i.price, 3)} <span className={`text-[11px] ${tone(i.changePercent!)}`}>{pct(i.changePercent!)}</span></> : pct(i.changePercent!)}
                      </div>
                    </button>
                  );
                })}
              </div>}
              {picked && (() => {
                const i = idx(picked);
                const n = idxNews[picked];
                if (!i) return null;
                return (
                  <div className={`${bare ? 'mb-3' : 'mt-2'} rounded-lg bg-bg-hover px-4 py-3`}>
                    {n === 'loading' || !n ? <Loading text="Lecture des articles du jour…" /> : <RecapRow t={indexTwo(i, data.indices, n, cutoff)} />}
                  </div>
                );
              })()}
              {!bare && !picked && chips.some((i) => INDEX_QUERY[i.id]) && <p className="mt-1 text-xs text-ink-faint">Clique sur un indice pour savoir pourquoi il bouge.</p>}
              {top.length > 0 ? (
                <div className={bare ? '' : 'mt-4'}>
                  <div className={bare ? 'border-b-[1.5px] border-line pb-2 text-[15px] font-semibold text-ink' : 'text-[13px] font-semibold text-ink'}>{page ? 'Tes lignes aujourd’hui' : 'Ce qui a fait bouger ta journée'}</div>
                  {top.map((l) => (
                    <div key={l.key} className="border-t border-line-soft py-2.5 first:mt-1.5">
                      <RecapRow t={lineTwo(l, data.news[l.key] ?? [], cutoff)} right={<span className={`num whitespace-nowrap text-[13.5px] font-semibold ${tone(l.pct)}`}>{pct(l.pct)} · {signed(l.dayEur)}</span>} />
                    </div>
                  ))}
                  {rest.length > 0 && (
                    <>
                      <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className="mt-1 text-xs font-semibold text-ink-muted hover:text-ink">{more ? 'Masquer les autres lignes' : `+ ${rest.length} autre${rest.length > 1 ? 's' : ''} ligne${rest.length > 1 ? 's' : ''}`}</button>
                      <Unfold open={more}>{rest.map((l) => (
                        <div key={l.key} className="flex items-baseline justify-between gap-3 border-t border-line-soft py-2 text-[13px]">
                          <span className="min-w-0 truncate text-ink" title={l.why}>{l.name}{l.tag ? <span className="text-ink-muted"> · {TAG_LABEL[l.tag]}</span> : null}</span>
                          <span className={`num whitespace-nowrap font-semibold ${tone(l.pct)}`}>{pct(l.pct)} · {signed(l.dayEur)}</span>
                        </div>
                      ))}</Unfold>
                    </>
                  )}
                </div>
              ) : !busy && <>{bare && <div className="border-b-[1.5px] border-line pb-2 text-[15px] font-semibold text-ink">Tes lignes aujourd’hui</div>}<p className="mt-3 text-[13px] text-ink-muted">Pas encore de mouvement lu pour tes lignes aujourd’hui.</p></>}
              <p className="mt-2.5 text-[11.5px] text-ink-faint">Raison repérée dans les titres des articles du jour (journaux financiers, via Google Actualités et Yahoo Finance), sans IA : à vérifier dans l’article. Ni avis ni conseil.</p>
            </>
          )}
        </>
      )}
    </section>
  );
}
