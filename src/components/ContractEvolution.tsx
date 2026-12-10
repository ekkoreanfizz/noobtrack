import { chartTip } from '@/components/ChartTip';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { ContractStatement } from '@/contractStatement';
import { eur, eur0, fr } from '@/format';
import { useChartColors } from '@/theme';

const dateFr = (iso: string) => iso.split('-').reverse().join('/');

/** Assurance vie / PER read from statements: value against total paid in, statement after statement. */
export default function ContractEvolution({ statements, onImport }: { statements: ContractStatement[]; onImport: () => void }) {
  const colors = useChartColors();
  const rows = statements.map((s) => ({ d: dateFr(s.date), valeur: s.value, verse: s.paidIn }));
  const last = statements[statements.length - 1];
  const prev = statements[statements.length - 2];
  const gain = last.value - last.paidIn;
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-ink">Évolution du contrat</h2>
        <button onClick={onImport} className="text-[13px] font-semibold text-brand hover:underline">Importer un nouveau relevé</button>
      </div>
      <div className="num mt-2 flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
        <div><div className="text-xs text-ink-muted">Au {dateFr(last.date)}</div><div className="text-[17px] font-semibold text-ink">{eur(last.value)}</div></div>
        <div><div className="text-xs text-ink-muted">Total versé</div><div className="text-[17px] text-ink">{eur(last.paidIn)}</div></div>
        <div><div className="text-xs text-ink-muted">Plus-value</div><div className={`text-[17px] font-semibold ${gain >= 0 ? 'text-gain' : 'text-accent-red'}`}>{gain >= 0 ? '+' : '−'}{eur(Math.abs(gain))}{last.paidIn > 0 ? ` (${gain >= 0 ? '+' : '−'}${fr(Math.abs(gain / last.paidIn) * 100, 1)} %)` : ''}</div></div>
        {prev && (() => {
          // Gain since the previous statement, money paid in between left out.
          const g = last.value - prev.value - (last.paidIn - prev.paidIn);
          return <div><div className="text-xs text-ink-muted">Depuis le {dateFr(prev.date)}</div><div className={`text-[17px] ${g >= 0 ? 'text-gain' : 'text-accent-red'}`}>{g >= 0 ? '+' : '−'}{eur(Math.abs(g))}</div></div>;
        })()}
      </div>
      {rows.length > 1 ? (
        <div className="mt-3 h-[200px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows} margin={{ top: 6, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={colors.grid} vertical={false} />
              <XAxis dataKey="d" tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: colors.muted, fontSize: 11 }} axisLine={false} tickLine={false} width={56} tickFormatter={(v) => `${Math.round(v / 100) / 10} k`} />
              <Tooltip content={chartTip({
                title: (l) => `Relevé du ${String(l)}`, value: (v) => eur0(v), name: (k) => (k === 'valeur' ? 'Valeur' : 'Total versé'),
                total: (r) => <span className="flex justify-between gap-3"><span className="text-ink-muted">Plus-value</span><span className="font-semibold">{eur0((Number(r.valeur) || 0) - (Number(r.verse) || 0))}</span></span>,
              })} />
              <Line dataKey="verse" stroke="rgb(var(--second))" strokeDasharray="4 4" strokeWidth={2} dot={false} />
              <Line dataKey="valeur" stroke="rgb(var(--brand))" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="mt-2 text-xs text-ink-muted">La courbe apparaîtra au prochain relevé importé. Les arbitrages ne faussent pas la plus-value : seuls tes versements comptent comme argent ajouté.</p>
      )}
    </div>
  );
}
