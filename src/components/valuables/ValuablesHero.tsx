import Amount from '@/components/Amount';
import type { Valuable } from '@/types';
import { eur0, fr } from '@/format';
import { currentValue, isStale, paidTotal, qty, VALUABLE_CATEGORIES, valuablesTotals } from '@/valuables';

export const CATEGORY_COLORS: Record<string, string> = {
  Collection: '#e3b5d3', Montre: '#8fc1d6', 'Or / métal physique': '#f0c674', Véhicule: '#c4cf8f', Art: '#e8a98f', Autre: '#e8d5c0',
};
const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5';
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${eur0(Math.abs(n))}`;
const pct = (p: number) => `${p >= 0 ? '+' : ''}${fr(p, 1)}\u00a0%`;

/** Band of the Objets de valeur page: estimated value, what was paid, the gain, and each category with its value and its gain. */
export default function ValuablesHero({ list, onCategory }: { list: Valuable[]; onCategory: (c: string) => void }) {
  const t = valuablesTotals({ valuables: list });
  const stale = list.filter((v) => isStale(v)).length;
  const cats = VALUABLE_CATEGORIES.map((c) => {
    const items = list.filter((v) => v.category === c);
    const tt = valuablesTotals({ valuables: items });
    return { c, value: tt.value, paid: items.reduce((s, v) => s + paidTotal(v), 0), gainPct: tt.gainPct, n: items.reduce((s, v) => s + qty(v), 0) };
  }).filter((x) => x.n > 0).sort((a, b) => b.value - a.value);
  const top = Math.max(1, ...cats.map((x) => x.value));
  const best = [...list].filter((v) => v.purchasePrice > 0).sort((a, b) => (currentValue(b) - paidTotal(b)) - (currentValue(a) - paidTotal(a)))[0];

  return (
    <section aria-label="Objets de valeur" className="page-band grid gap-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">Objets de valeur · {t.items} objet{t.items > 1 ? 's' : ''}{t.items !== list.length ? ` sur ${list.length} lignes` : ''}</div>
        <div className="font-display num mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]"><Amount value={t.value} /></div>
        <div className="num mt-1.5 flex flex-wrap gap-1.5 text-[12.5px]">
          {t.gainPct !== null && <span className={`rounded-full bg-white/15 px-2.5 py-0.5 font-semibold ${t.gain >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`} title="Sur les objets dont le prix payé est connu">{pct(t.gainPct)} depuis l’achat</span>}
          {stale > 0 ? <span className="rounded-full bg-[#ffd8a8]/25 px-2.5 py-0.5 font-semibold text-[#ffe2bf]" title="Estimations de plus de 6 mois">{stale} estimation{stale > 1 ? 's' : ''} à mettre à jour</span>
            : <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[#f1e6da]">estimations à jour</span>}
        </div>
        {t.value > 0 && (
          <>
            <div className="mt-5 flex h-2.5 gap-0.5 overflow-hidden rounded-full">
              {cats.filter((x) => x.value > 0).map((x) => <i key={x.c} style={{ width: `${(x.value / t.value) * 100}%`, background: CATEGORY_COLORS[x.c] }} />)}
            </div>
          </>
        )}
        <div className="num amount-boxes band-foot mt-4 gap-2.5">
          <div className={box} title="Les objets sans prix payé comptent pour 0"><div className="text-xs text-[#e9dccd]">Payé</div><div className="mt-0.5 text-[19px] font-semibold">{eur0(t.paid)}</div></div>
          <div className={box} title="Valeur estimée moins prix payé, sur les objets dont le prix est connu"><div className="text-xs text-[#e9dccd]">Plus-value estimée</div><div className="mt-0.5 text-[19px] font-semibold">{t.gainPct === null ? '—' : signed(t.gain)}</div></div>
        </div>
      </div>
      <div className="min-w-0">
        <div className="num flex flex-wrap items-baseline justify-between gap-2 text-[13px] text-[#e9dccd]">
          <span>Par catégorie</span>
          {best && currentValue(best) > paidTotal(best) && <span>plus belle plus-value : <b className="font-semibold text-white">{best.name}</b> ({signed(currentValue(best) - paidTotal(best))})</span>}
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {cats.map((x) => (
            <button key={x.c} type="button" onClick={() => onCategory(x.c)} title={`N’afficher que « ${x.c} »`}
              className="num grid grid-cols-[minmax(0,180px)_minmax(0,1fr)_88px_64px] items-center gap-3 rounded-xl px-2 py-1.5 text-left text-[13px] hover:bg-white/10">
              <span className="truncate"><span style={{ color: CATEGORY_COLORS[x.c] }}>●</span> {x.c}</span>
              <span className="relative h-2.5 overflow-hidden rounded-full bg-white/10">
                <i className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(x.value / top) * 100}%`, background: CATEGORY_COLORS[x.c] }} />
                {x.paid > 0 && <i className="absolute inset-y-[-2px] w-0.5 bg-white/80" style={{ left: `${Math.min(100, (x.paid / top) * 100)}%` }} title={`Payé : ${eur0(x.paid)}`} />}
              </span>
              <span className="text-right font-semibold text-white">{eur0(x.value)}</span>
              <span className={`text-right ${x.gainPct === null ? 'text-[#e0cfbd]' : x.gainPct >= 0 ? 'text-[#c9f0d6]' : 'text-[#ffc9c2]'}`}>{x.gainPct === null ? '—' : pct(x.gainPct)}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-[#e0cfbd]">Le petit trait blanc sur chaque barre montre ce que tu as payé. Clique sur une catégorie pour ne voir qu’elle.</p>
      </div>
    </section>
  );
}
