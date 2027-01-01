import { BAND_CLASS } from '@/components/market/SessionBand';
import { splitOf, type Mark, type Position } from '@/valuation';
import { money, offRange } from '@/valuationWords';
import type { Zones } from '@/components/analysis/value/useZones';

/** Dear or not, at a glance: the word, the next zone under the price, and a ruler with both. `hot`: the zone under the mouse. */
export default function ValueBand({ price, ccy, pos, on, reason, zones, hot }: { price: number; ccy: string; pos: Position | null; on: Mark[]; reason?: string; zones: Zones; hot: number | null }) {
  const why = pos ? (offRange(pos.word) && splitOf(on)) || pos.why : '';
  const has = !!pos && pos.state !== 'none', z = zones.list, near = zones.near, top = zones.top, m = (x: number) => money(x, ccy), two = (a: number, b: number) => `${m(a).replace(/\u00a0\D+$/, '')} à ${m(b)}`;
  const all = [price, ...(has ? [pos.lo, pos.hi] : []), ...z.flatMap((x) => [x.lo, x.hi]), ...(near ? [near.lo] : []), ...(top ? [top.lo, top.hi] : [])], low = Math.min(...all), high = Math.max(...all), room = (high - low || price * 0.1) * 0.2;
  const x0 = Math.max(0, low - room), x1 = high + room, at = (v: number) => Math.max(0, Math.min(100, ((v - x0) / (x1 - x0)) * 100));
  const inside = z.find((x) => price >= x.lo && price <= x.hi), next = inside ?? z.find((x) => x.hi < price);
  const seg = 'absolute top-[44px] flex h-[26px] items-center justify-center overflow-hidden whitespace-nowrap text-[13px] font-medium text-[#2b2118]';
  /* A price just past an edge still counts as usual: the part is drawn up to it. */
  const lo = !has ? 0 : pos.state === 'low' ? pos.lo : Math.min(pos.lo, price), hi = !has ? 0 : pos.state === 'high' ? pos.hi : Math.max(pos.hi, price);
  /* The word of a part goes on the wider side of the price, never under its line. */
  const word = (text: string, a: number, b: number) => { const p = at(price), [l, r] = p > a && p < b ? (p - a > b - p ? [a, p] : [p, b]) : [a, b]; return r - l > text.length * 0.62 && <span className="absolute -translate-x-1/2" style={{ left: `${(((l + r) / 2 - a) / (b - a)) * 100}%` }}>{text}</span>; };
  /* A limit is written only where the price's own label leaves it room. */
  const limit = (v: number) => at(v) > 3 && Math.abs(at(v) - at(price)) > 7 && <span className="absolute top-[22px] -translate-x-1/2 whitespace-nowrap text-[13px] text-white/80" style={{ left: `${at(v)}%` }}>{m(v)}</span>;
  const apart = z.length < 2 || Math.abs(at((z[0].lo + z[0].hi) / 2) - at((z[1].lo + z[1].hi) / 2)) > 9;
  return (
    <section className={`${BAND_CLASS} num`} aria-label="Chère ou pas ?">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-[620px]"><h3 className="font-display text-[36px] font-semibold leading-tight">{pos?.word ?? 'Pas de prix habituel'}</h3><p className="mt-1 text-[15px] text-white/90">{pos ? `${why[0].toUpperCase()}${why.slice(1)}.` : reason}</p></div>
        {z.length > 0 && <div className="text-right"><div className="text-[13px] text-white/80">{inside ? 'Le cours est dans la zone' : next ? 'Prochaine zone de prix' : 'Le cours est sous les zones'}</div>
          {next && <div className="font-display text-[27px] font-semibold leading-tight">{two(next.lo, next.hi)}</div>}
          {next && !inside && <div className="text-[13px] text-white/80">{Math.max(1, Math.round((1 - next.hi / price) * 100))}{'\u00a0'}% sous le cours</div>}</div>}
      </div>
      <div className={`relative mt-4 ${apart ? 'h-[126px]' : 'h-[150px]'}`} role="img" aria-label={`Cours ${money(price, ccy, 2)}${has ? `, prix habituel ${two(pos.lo, pos.hi)}` : ''}${z.map((x, i) => `, zone ${i + 1} : ${two(x.lo, x.hi)}`).join('')}${top ? `, plafond : ${two(top.lo, top.hi)}` : ''}`}>
        {has ? <>
          <div className={`${seg} left-0 rounded-l-lg bg-[#8fd0ac]`} style={{ width: `${at(lo)}%` }}>{word('Sous son prix habituel', 0, at(lo))}</div>
          <div className={`${seg} bg-[#f0dcb4]`} style={{ left: `${at(lo)}%`, width: `${at(hi) - at(lo)}%` }}>{word('Prix habituel', at(lo), at(hi))}</div>
          <div className={`${seg} right-0 rounded-r-lg bg-[#f0a394]`} style={{ left: `${at(hi)}%` }}>{word('Chère', at(hi), 100)}</div>
          {limit(lo)}{at(hi) - at(lo) > 7 && limit(hi)}
        </> : <div className={`${seg} inset-x-0 rounded-lg bg-white/25`} />}
        <div className="absolute top-[36px] h-[42px] w-[3px] -translate-x-1/2 rounded bg-white" style={{ left: `${at(price)}%` }} />
        <div className="absolute top-2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-white px-2 py-0.5 text-[14px] font-medium text-[#2b2118]" style={{ left: `${Math.max(4, Math.min(96, at(price)))}%` }}>{money(price, ccy, 2)}</div>
        {z.map((x, i) => (
          <div key={i} className="absolute top-[82px]" style={{ left: `${at(x.lo)}%`, width: `${Math.max(0.6, at(x.hi) - at(x.lo))}%` }}>
            <i className={`block h-[5px] rounded-sm ${hot === i ? 'bg-white' : 'bg-[#7fc0f5]'}`} />
            <div className={`absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-center text-[13px] leading-snug ${hot === i ? 'text-white' : 'text-[#d6ebfd]'}`} style={{ top: apart || !i ? 9 : 33 }}><b className="text-white">Zone {i + 1}</b> · {x.from === 'tino' ? 'Tino' : x.from === 'toi' ? 'à toi' : 'calcul'}{apart ? <br /> : ' · '}{two(x.lo, x.hi)}</div>
          </div>
        ))}
        {top && <div className="absolute top-[82px]" style={{ left: `${at(top.lo)}%`, width: `${Math.max(0.6, at(top.hi) - at(top.lo))}%` }} title={top.peak ? 'Son plus haut : le cours peut y buter.' : 'Le cours y a déjà buté.'}>
          <i className="block h-[5px] rounded-sm bg-[#f0a394]" />
          <div className="absolute left-1/2 top-[9px] -translate-x-1/2 whitespace-nowrap text-center text-[13px] leading-snug text-[#fbdcd5]"><b className="text-white">Plafond</b>{top.peak ? ' · son plus haut' : ''}<br />{two(top.lo, top.hi)}</div></div>}
        {near && <div className="absolute top-[82px]" style={{ left: `${at((near.lo + near.hi) / 2)}%` }}><i className="block h-[5px] w-1 -translate-x-1/2 rounded-sm bg-[#7fc0f5]" />
          {(!z[0] || at(near.lo) - at(z[0].hi) > 7) && <span className="absolute left-0 top-[9px] -translate-x-1/2 whitespace-nowrap text-[13px] text-[#d6ebfd]" title="Support le plus proche sur la dernière année, vu en bougies d’un jour">support à {m((near.lo + near.hi) / 2)}</span>}</div>}
      </div>
    </section>
  );
}
