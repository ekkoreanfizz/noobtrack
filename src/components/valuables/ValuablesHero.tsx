import Amount from '@/components/Amount';
import type { Valuable } from '@/types';
import { eur0, fr } from '@/format';
import { tintOf } from '@/shelves';
import { valuablesTotals } from '@/valuables';

const box = 'rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2.5';
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${eur0(Math.abs(n))}`;

/** Band of the Objets de valeur page: what everything is worth, what was paid, and the biggest shelves (a click shows only that one). */
export default function ValuablesHero({ list, shelves, shelf, onShelf }: { list: Valuable[]; shelves: { name: string; value: number }[]; shelf: string | null; onShelf: (s: string) => void }) {
  const t = valuablesTotals({ valuables: list });
  const parts = shelves.filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  const top = parts.length > 8 ? parts.slice(0, 7) : parts, rest = parts.slice(top.length);
  return (
    <section aria-label="Objets de valeur" className="num page-band grid gap-x-10 gap-y-6 rounded-2xl border-[1.5px] border-[rgb(var(--band-1))] bg-[linear-gradient(135deg,rgb(var(--band-1))_0%,rgb(var(--band-2))_60%,rgb(var(--band-3))_100%)] px-6 py-6 text-white shadow-[0_3px_0_rgb(var(--band-0)),0_8px_20px_rgb(43_33_24/0.13)] sm:px-7 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col">
        <div className="text-[13px] text-[#e9dccd]">{t.items} objet{t.items > 1 ? 's' : ''}</div>
        <div className="font-display mt-1 text-[40px] font-semibold leading-tight tracking-tight sm:text-[50px]"><Amount value={t.value} /></div>
        <div className="amount-boxes band-foot mt-4 gap-2.5">
          <div className={box} title="Les objets sans prix payé comptent pour 0"><div className="text-xs text-[#e9dccd]">Payé</div><div className="mt-0.5 text-[19px] font-semibold">{eur0(t.paid)}</div></div>
          <div className={box} title="Valeur moins prix payé, sur les objets dont le prix est connu"><div className="text-xs text-[#e9dccd]">Plus-value{t.gainPct !== null && ` ${t.gainPct >= 0 ? '+' : ''}${fr(t.gainPct, 0)}\u00a0%`}</div><div className="mt-0.5 text-[19px] font-semibold">{t.gainPct === null ? '—' : signed(t.gain)}</div></div>
        </div>
      </div>
      {t.value > 0 && (
        <div className="flex min-w-0 flex-col justify-center gap-0.5 text-[13.5px]">
          {top.map((s) => (
            <button key={s.name} type="button" onClick={() => onShelf(s.name)} title={`${s.name}\n${Math.round((s.value / t.value) * 100)}\u00a0% du total`} aria-label={`${s.name} : ${eur0(s.value)}`}
              className={`grid grid-cols-[minmax(0,110px)_minmax(0,1fr)_auto] items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-[opacity,background-color] hover:bg-white/10 sm:grid-cols-[minmax(0,150px)_minmax(0,1fr)_76px] ${shelf && shelf !== s.name ? 'opacity-40' : ''}`}>
              <span className="truncate">{s.name}</span>
              <i className="block h-3 rounded-full transition-[width] duration-500" style={{ width: `max(0.75rem, ${(s.value / top[0].value) * 100}%)`, background: tintOf(s.name) }} />
              <span className="whitespace-nowrap text-right font-semibold">{eur0(s.value)}</span>
            </button>
          ))}
          {rest.length > 0 && <div className="px-2 pt-1 text-[13px] text-[#e9dccd]">et {rest.length} autres rayons, {eur0(rest.reduce((sum, s) => sum + s.value, 0))}</div>}
        </div>
      )}
    </section>
  );
}
