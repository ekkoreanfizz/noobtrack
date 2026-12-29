import type { ReactNode } from 'react';
import { amount, owes, owns, perShare, type Group } from '@/balance';
import { eur, FIRST, fr } from '@/format';
import { useBalance } from '@/useBalance';
import type { Sheet } from '../../../server/balanceSources';

const NB = '\u00a0', MONTH = { month: 'long', year: 'numeric' } as const;
const say = (d: string, how: Intl.DateTimeFormatOptions = { day: 'numeric', ...MONTH }) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', how).replace(...FIRST);
const each = (x: number) => eur(x, Math.abs(x) < 100 ? 2 : 0);

function Column({ title, total, ccy, groups }: { title: string; total: number; ccy: string; groups: Group[] }) {
  return (
    <div className="flex min-w-0 flex-col">
      <div className="flex items-baseline justify-between"><h4 className="text-[14px] font-medium text-ink">{title}</h4><span className="num text-[14px] text-ink-muted">{amount(total, ccy)}</span></div>
      <div className="mt-3 flex h-[404px] flex-col gap-3">
        {groups.map((g) => { const tone = `rgb(var(--${g.tone}))`; return (
          <div key={g.name} className="flex gap-3" style={g.parts.length ? { flex: `${Math.max(g.v, total * 0.12)} 1 0` } : undefined}>
            <i className="w-1.5 shrink-0 rounded-full" style={{ background: tone }} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-baseline justify-between gap-2 text-[13px] text-ink-muted"><span>{g.name}</span><span className="num shrink-0">{amount(g.v, ccy)}{g.v > 0 && `, ${fr((g.v / total) * 100, 0)}${NB}%`}</span></div>
              {!g.parts.length && <p className="text-[13px] text-ink">Sous zéro : ses dettes dépassent tout ce qu’elle possède.</p>}
              {g.parts.map((x) => <div key={x.label} className="num flex min-h-[24px] items-center justify-between gap-2 overflow-hidden rounded-md px-2.5 text-[13.5px] text-ink" style={{ flex: `${x.v} 1 0`, background: `color-mix(in srgb, ${tone} 16%, transparent)` }}><span className="truncate" title={x.label}>{x.label}</span><span className="shrink-0 font-medium">{amount(x.v, ccy)}</span></div>)}
            </div>
          </div>); })}
      </div>
    </div>
  );
}

/** One value per share against the price (the black mark). `none`: said in place of the gap when there is no value above zero. */
function Against({ name, how, v, price, top, none }: { name: string; how: string; v: number | null; price: number; top: number; none: string }) {
  const gap = v !== null && v > 0 ? (price / v - 1) * 100 : null;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3"><span className="text-[14px] font-medium text-ink">{name}</span><span className="num text-[20px] font-semibold text-ink">{v === null ? '—' : v <= 0 ? 'Sous zéro' : each(v)}</span></div>
      <div className="relative mt-1.5 h-2.5 rounded-full bg-bg-hover">
        {v !== null && v > 0 && <i className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${(v / top) * 100}%` }} />}
        <i className="absolute -inset-y-1 w-[3px] rounded bg-ink" style={{ left: `${(price / top) * 100}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between gap-3 text-[13px] text-ink-muted"><span>{how}</span><span className="num shrink-0">{gap === null ? none : gap >= 0 ? `cours ${fr(gap, 0)}${NB}% au-dessus` : `cours ${fr(-gap, 0)}${NB}% en dessous`}</span></div>
    </div>
  );
}

function Years({ years }: { years: { end: string; v: number }[] }) {
  const max = Math.max(...years.map((x) => x.v));
  if (years.length < 2 || max <= 0) return null;
  const month = years[0].end.slice(5, 7);
  return (
    <div className="mt-auto">
      <h4 className="text-[14px] font-medium text-ink">Valeur comptable par action</h4>
      <div className="mt-2 flex h-[110px] items-end gap-3">
        {years.map((x, i) => <div key={x.end} className="num flex flex-1 flex-col items-center gap-1 text-[12.5px]"><span className="whitespace-nowrap text-ink">{eur(x.v, max < 20 ? 1 : 0)}</span><i className={`w-full rounded-t ${i === years.length - 1 ? 'bg-brand' : 'bg-line-strong'}`} style={{ height: `${Math.max(0, x.v / max) * 68}px` }} /><span className="whitespace-nowrap text-ink-muted">{x.end.slice(5, 7) === month ? x.end.slice(0, 4) : say(x.end, { month: 'short', year: 'numeric' })}</span></div>)}
      </div>
    </div>
  );
}

const FROM: Record<Sheet['source'], string> = { sec: 'comptes officiels (SEC)', rapport: 'rapport officiel', yahoo: 'Yahoo Finance' };
/* A zip is the official file for machines: nothing to read there. */
const from = (s: Sheet): ReactNode => (s.url && !s.url.endsWith('.zip') ? <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">{FROM[s.source]}</a> : FROM[s.source]);
const note = 'mb-4 rounded-2xl border border-line bg-bg-card px-6 py-4 text-[13.5px]';

/** « Son bilan »: what the company owns, how it is paid for, and three values per share against the price (in euros). French and American companies, last accounts only. */
export default function BalanceCard({ symbol, isin, price }: { symbol: string; isin?: string; price: number }) {
  const { data, error, reload } = useBalance(symbol, isin);
  if (error) return <p className={`${note} text-ink`}>Son bilan n’a pas pu être lu ({error}). <button type="button" onClick={reload} className="font-medium text-brand hover:underline">Réessayer</button></p>;
  if (!data) return <p className={`${note} text-ink-muted`}>Lecture de son dernier bilan…</p>;
  if (data.none === 'attente') return <p className={`${note} text-ink`}><b className="font-medium">Son bilan :</b> {data.since ? `de nouveaux comptes sont parus le ${say(data.since)}, mais leur bilan complet n’est pas encore lisible ici.` : 'de nouveaux comptes ont dû paraître, mais ils ne sont pas encore lisibles ici.'} L’ancien n’est pas montré : ses chiffres sont dépassés.</p>;
  const s = data.sheet;
  if (!s) return null;
  const p = perShare(data), top = p ? Math.max(price, p.book, p.tangible ?? 0, p.graham ?? 0) * 1.08 : 0;
  return (
    <section aria-label="Son bilan" className="mb-4 rounded-2xl border border-line bg-bg-card p-6">
      <div className="flex items-baseline justify-between gap-4"><h3 className="text-[17px] font-semibold text-ink">Son bilan</h3><span className="text-[13px] text-ink-muted">derniers comptes parus, au {say(s.end)}, {from(s)}</span></div>
      <div className={`mt-4 grid gap-8 ${p ? 'xl:grid-cols-[1fr_1fr_1.15fr]' : 'xl:grid-cols-2'}`}>
        <Column title="Ce qu’elle possède" total={s.total} ccy={s.currency} groups={owns(s)} />
        <Column title="Comment c’est financé" total={s.total} ccy={s.currency} groups={owes(s)} />
        {p && (
          <div className="flex flex-col gap-5">
            <div className="flex items-baseline justify-between"><h4 className="text-[14px] font-medium text-ink">Par action, face au cours</h4><span className="num flex items-center gap-2 text-[14px] text-ink-muted"><i className="h-3.5 w-[3px] rounded bg-ink" />cours {eur(price)}</span></div>
            <Against name="Valeur comptable" how="tout ce qu’elle possède, moins toutes ses dettes" v={p.book} price={price} top={top} none="dettes plus grandes que ses biens" />
            <Against name="Valeur tangible" how="sans le goodwill ni les marques et brevets" v={p.tangible} price={price} top={top} none={p.tangible === null ? 'chiffres pas assez sûrs' : p.book <= 0 ? 'dettes plus grandes que ses biens' : 'tout vient du goodwill et des marques'} />
            <Against name="Valeur de Graham" how="seulement l’argent à moins d’un an, moins toutes ses dettes" v={p.graham} price={price} top={top} none={p.graham === null ? 'pas publié à part' : 'cas le plus courant'} />
            <Years years={p.years} />
          </div>
        )}
      </div>
      {!p && <p className="mt-4 text-[13px] text-ink-muted">Les valeurs par action ne sont pas montrées : le nombre d’actions n’a pas pu être lu.</p>}
    </section>
  );
}
