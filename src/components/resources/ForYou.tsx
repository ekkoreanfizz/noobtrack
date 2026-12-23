import { BAND_CLASS } from '@/components/market/SessionBand';
import { TieBadge } from '@/components/resources/Tie';
import type { Tie } from '@/useMine';

export interface Spot { label: string; title: string; open: () => void }
export interface MineRow { symbol: string; name: string; tie: Exclude<Tie, null>; spots: Spot[] }

/** Band of « Ressources »: the user's own and followed titles that the latest videos and articles talk about, and where. */
export default function ForYou({ rows, loading }: { rows: MineRow[]; loading: boolean }) {
  const mine = rows.filter((r) => r.tie === 'mine').length, watch = rows.length - mine;
  const head = [mine ? `${mine} de tes titres` : '', watch ? `${watch}${mine ? '' : ` titre${watch > 1 ? 's' : ''}`} de ta watchlist` : ''].filter(Boolean).join(' et ');
  return (
    <section aria-label="Tes titres dont on parle" className={BAND_CLASS}>
      <p className="text-[13px] text-[#e9dccd]">Dans les dernières vidéos et les derniers articles</p>
      <p className="mt-1 font-display text-[24px] font-semibold leading-snug">{rows.length ? `On parle de ${head}` : loading ? 'Recherche de tes titres…' : 'Aucun de tes titres n’est cité en ce moment'}</p>
      {rows.length > 0 ? (
        <ul className="mt-3.5 grid gap-2.5 [grid-template-columns:repeat(auto-fill,minmax(min(230px,100%),1fr))]">
          {rows.map((r) => (
            <li key={r.symbol} className="rounded-xl bg-[#fdfbf7] px-3 py-2.5 text-[#2b2118]">
              <div className="flex items-center justify-between gap-2"><span className="truncate text-[14px] font-semibold">{r.name}</span><TieBadge tie={r.tie} /></div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {r.spots.map((s) => <button key={s.label} type="button" onClick={s.open} title={s.title} className="num rounded-full bg-[#eee3d5] px-2.5 py-0.5 text-[12px] font-semibold text-[#5a3d29] hover:bg-[#e3d3bf]">{s.label}</button>)}
              </div>
            </li>
          ))}
        </ul>
      ) : !loading && <p className="mt-1.5 text-[13px] text-[#e9dccd]">Dès qu’une vidéo ou un article cite un titre que tu as ou que tu suis, il apparaît ici avec le bon moment.</p>}
    </section>
  );
}
