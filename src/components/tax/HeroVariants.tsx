import type { BracketDetail } from '@/tax';
import { eur0, fr } from '@/format';

/** Proposition 1: where you are on the scale, how far the next bracket is, what PER would bring you down. */
export function BracketGauge({ brackets, parts, tmi, taxable, perCap }: { brackets: BracketDetail[]; parts: number; tmi: number; taxable: number; perCap: number }) {
  const rows = brackets.map((b) => ({ rate: b.rate, from: b.from * parts, to: b.to ? b.to * parts : 0 }));
  const cur = rows.find((b) => b.rate === tmi);
  const next = rows.find((b) => cur && b.from >= (cur.to || Infinity));
  const lower = rows.filter((b) => cur && b.from < cur.from).slice(-1)[0];
  const end = Math.max(taxable * 1.35, (next?.from ?? taxable) * 1.08);
  const x = (v: number) => `${Math.min(100, (v / end) * 100)}%`;
  const toNext = next ? next.from - taxable : null;
  const toLower = cur && lower && cur.rate > 0 ? taxable - cur.from : null;
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-[#e9dccd]">Où tu es sur le barème · revenu après abattement {eur0(taxable)}</div>
      <div className="relative mt-9 h-4">
        <div className="absolute inset-0 flex overflow-hidden rounded-full">
          {rows.filter((b) => b.from < end).map((b) => (
            <div key={b.rate} style={{ width: `calc(${x(Math.min(end, b.to || end))} - ${x(b.from)})`, background: b.rate === tmi ? '#ffffff' : `rgba(255,255,255,${0.12 + b.rate / 150})` }}
              className={`grid place-items-center border-r border-[#4a3222] text-[11px] font-semibold ${b.rate === tmi ? 'text-[#4a3222]' : 'text-white'}`}>{b.rate}{'\u00a0'}%</div>
          ))}
        </div>
        <div className="absolute -top-8 -translate-x-1/2 text-center" style={{ left: x(taxable) }}>
          <div className="num whitespace-nowrap rounded-full bg-[#c9f0d6] px-2 py-0.5 text-[11.5px] font-semibold text-[#2b2118]">toi</div>
          <div className="mx-auto h-3 w-0.5 bg-[#c9f0d6]" />
        </div>
      </div>
      <div className="num mt-1.5 flex justify-between text-[11px] text-[#e0cfbd]"><span>0 €</span><span>{eur0(end)}</span></div>
      <div className="num mt-4 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5" title="Revenu imposable en plus avant d’entrer dans la tranche suivante (seuils multipliés par le nombre de parts)">
          <div className="text-xs text-[#e9dccd]">Avant la tranche à {next ? `${next.rate}\u00a0%` : '—'}</div>
          <div className="mt-0.5 text-[19px] font-semibold">{toNext !== null ? `encore ${eur0(toNext)}` : 'tranche la plus haute'}</div>
        </div>
        <div className="rounded-xl border border-white/15 bg-white/[0.08] px-3.5 py-2.5" title="Versements PER déductibles qui feraient sortir toute ta part de revenu de ta tranche actuelle, dans la limite de ton plafond PER">
          <div className="text-xs text-[#e9dccd]">Pour repasser à {lower ? `${lower.rate}\u00a0%` : '—'}</div>
          <div className="mt-0.5 text-[19px] font-semibold">{toLower !== null ? `${eur0(toLower)} de PER` : '—'}</div>
          {toLower !== null && <div className="text-[11.5px] text-[#e9dccd]">{toLower > perCap ? `plus que ton plafond PER (${eur0(perCap)})` : `≈ ${eur0(toLower * tmi / 100)} d’impôt en moins`}</div>}
        </div>
      </div>
      <p className="mt-3 text-[12px] text-[#e0cfbd]">Seuls les euros au-dessus d’un seuil sont taxés au taux de la tranche suivante.</p>
    </div>
  );
}

/** Proposition 2: tax without and with PER and gifts, what each saves, and the monthly amount. */
export function BeforeAfter({ without, final, perSave, giftSave, tmi }: { without: number; final: number; perSave: number; giftSave: number; tmi: number }) {
  const max = Math.max(1, without);
  const bar = (v: number, color: string) => <div className="h-7 rounded-lg" style={{ width: `${(v / max) * 100}%`, background: color }} />;
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-[#e9dccd]">Ton impôt sans rien faire, et avec tes versements</div>
      <div className="num mt-3 flex flex-col gap-3">
        <div><div className="mb-1 flex justify-between text-[12.5px]"><span>Sans PER ni dons</span><b>{eur0(without)}</b></div>{bar(without, 'rgba(255,255,255,0.35)')}</div>
        <div><div className="mb-1 flex justify-between text-[12.5px]"><span>Avec tes versements</span><b>{eur0(final)}</b></div>
          <div className="flex h-7 gap-0.5">{bar(final, '#ffffff')}
            {perSave > 0.5 && <div className="grid h-7 place-items-center rounded-lg bg-[#c9f0d6] px-1 text-[11px] font-semibold text-[#2b2118]" style={{ width: `${(perSave / max) * 100}%` }}>PER</div>}
            {giftSave > 0.5 && <div className="grid h-7 place-items-center rounded-lg bg-[#f0c674] px-1 text-[11px] font-semibold text-[#2b2118]" style={{ width: `${(giftSave / max) * 100}%` }}>dons</div>}
          </div>
        </div>
      </div>
      <div className="num mt-4 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2.5" title="Économie due aux versements sur le PER"><div className="text-xs text-[#e9dccd]">Grâce au PER</div><div className="mt-0.5 text-[17px] font-semibold text-[#c9f0d6]">−{eur0(perSave)}</div></div>
        <div className="rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2.5" title="Réduction d’impôt des dons"><div className="text-xs text-[#e9dccd]">Grâce aux dons</div><div className="mt-0.5 text-[17px] font-semibold text-[#f0c674]">−{eur0(giftSave)}</div></div>
        <div className="rounded-xl border border-white/15 bg-white/[0.08] px-3 py-2.5" title="Impôt estimé divisé par 12 : un ordre d’idée de ton prélèvement à la source"><div className="text-xs text-[#e9dccd]">Par mois</div><div className="mt-0.5 text-[17px] font-semibold">≈ {eur0(final / 12)}</div></div>
      </div>
      <p className="mt-3 text-[12px] text-[#e0cfbd]">Sur 100 € de revenu imposable en plus, {fr(tmi, 0)} € partent en impôt (ta tranche marginale).</p>
    </div>
  );
}
