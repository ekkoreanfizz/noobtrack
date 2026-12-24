import { third, type Mark } from '@/valuation';
import { money } from '@/valuationWords';
import Help from '@/components/analysis/Help';

const WORDS = ['Pas chère', 'Normale', 'Chère'] as const;
const PILL = ['bg-gain/15 text-gain', 'bg-warn-bg text-accent-amber', 'bg-accent-red/15 text-accent-red'], FILL = ['bg-gain', 'bg-accent-amber', 'bg-accent-red'];
const COLS = 'grid grid-cols-[186px_minmax(0,1fr)_86px_92px] items-center gap-4';

/** Each mark: where today's price stands among the last ten years, and the usual price it gives. A switch counts it or not. */
export default function Gauges({ marks, isOn, onToggle, ccy }: { marks: Mark[]; isOn: (m: Mark) => boolean; onToggle: (m: Mark) => void; ccy: string }) {
  const on = marks.filter(isOn), off = marks.filter((m) => !isOn(m)), ranked = on.filter((m) => m.rank !== null), n = [0, 1, 2].map((k) => ranked.filter((m) => third(m.rank!) === k).length), top = [2, 0, 1].reduce((a, k) => (n[k] > n[a] ? k : a), 1);
  const row = (m: Mark) => {
    const active = isOn(m), t = m.rank === null ? null : third(m.rank);
    const help = `${m.ratio}. ${m.help}\nCalcul : ${m.calc}.${m.rank === null ? '' : `\nAujourd’hui, ${m.rank >= 50 ? `plus chère que ${m.rank}` : `moins chère que ${100 - m.rank}`}\u00a0% du temps sur ces 10 ans.`}${m.why ? `\nPas compté au départ : ${m.why}.` : ''}`;
    return (
      <div key={m.key} className={`${COLS} min-h-[54px]`}>
        <span className="flex items-center gap-2.5"><button type="button" role="switch" aria-checked={active} aria-label={`Compter : ${m.name}`} onClick={() => onToggle(m)} className={`relative h-5 w-[34px] shrink-0 rounded-full transition ${active ? 'bg-brand' : 'bg-line-strong'}`}><i className={`absolute top-[3px] h-3.5 w-3.5 rounded-full bg-white transition-[left] ${active ? 'left-[17px]' : 'left-[3px]'}`} /></button>
          <span className={`whitespace-nowrap text-[14px] font-semibold ${active ? 'text-ink' : 'text-ink-muted'}`}>{m.name}<Help text={help} /></span></span>
        {t === null ? <span className="text-[12.5px] text-ink-muted">comparé aux autres, pas à son passé</span>
          : <div className={`relative grid grid-cols-[1fr_2fr_1fr] gap-1 ${active ? '' : 'opacity-60'}`}>{[0, 1, 2].map((k) => <i key={k} className={`h-4 rounded ${k === 0 ? 'rounded-l-full' : k === 2 ? 'rounded-r-full' : ''} ${FILL[k]} ${k === t ? 'opacity-60' : 'opacity-20'}`} />)}
            <i className="absolute top-1/2 h-7 w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[2.5px] border-bg-card bg-brand" style={{ left: `${Math.max(3, Math.min(97, m.rank!))}%` }} /></div>}
        {t === null ? <span /> : <span className={`rounded-full py-1 text-center text-[13px] font-semibold ${PILL[t]} ${active ? '' : 'opacity-70'}`}>{WORDS[t]}</span>}
        <b className={`text-right font-display text-[17px] font-bold ${active ? 'text-ink' : 'text-ink-muted'}`}>{money(m.price, ccy)}</b>
      </div>
    );
  };
  return (
    <div className="num">
      <h4 className="text-[16px] font-semibold text-ink">{ranked.length ? `${['Pas chère', 'À un prix normal', 'Chère'][top]} d’après ${n[top]} repère${n[top] > 1 ? 's' : ''} sur ${ranked.length}` : 'Aucun repère compté'}</h4>
      <p className="text-[13px] text-ink-muted">Comparée aux 10 dernières années. Active ou coupe un repère : tout se recalcule.</p>
      <div className={`${COLS} mt-3 text-[13px] font-semibold`}><span /><span className="grid grid-cols-[1fr_2fr_1fr] gap-1 whitespace-nowrap text-center"><span className="text-gain">Pas chère</span><span className="text-accent-amber">Normale</span><span className="text-accent-red">Chère</span></span><span /><span className="text-right font-normal text-ink-muted">Prix habituel</span></div>
      {on.map(row)}
      {off.length > 0 && <details open={!on.length || undefined} className="mt-2 rounded-xl border border-line px-4"><summary className="cursor-pointer py-2.5 text-[13.5px] font-semibold text-brand">{off.length} repère{off.length > 1 ? 's' : ''} non compté{off.length > 1 ? 's' : ''}</summary>
        {off.map((m) => <div key={m.key} className="border-t border-line py-1">{row(m)}{m.why && <p className="-mt-1.5 pb-1.5 text-[12.5px] text-ink-muted">Pas compté : {m.why}.</p>}</div>)}</details>}
    </div>
  );
}
