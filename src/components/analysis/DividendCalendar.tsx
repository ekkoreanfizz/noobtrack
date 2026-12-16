import type { AppState } from '@/types';
import type { UpcomingDividend } from '@/dividendsAuto';
import type { LineDividend } from '@/dividendStats';
import { eur, fr } from '@/format';

const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dayLabel = (iso: string) => `${Number(iso.slice(8, 10))} ${SHORT[Number(iso.slice(5, 7)) - 1]}`;

/** Next 12 months of dividends, month by month: last year's dates one year later, with today's shares. */
export default function DividendCalendar({ state, upcoming, lines, onOpen }: {
  state: AppState; upcoming: UpcomingDividend[]; lines: LineDividend[]; onOpen: (key: string) => void;
}) {
  const toEur = (u: UpcomingDividend) => lines.find((l) => l.ticker === u.ticker && l.envelopeId === u.envelopeId)?.toEur ?? (u.currency === 'EUR' ? 1 : null);
  const rows = upcoming.map((u) => ({ ...u, eur: toEur(u) === null ? null : u.amount * toEur(u)! }));
  const total = rows.reduce((s, r) => s + (r.eur ?? 0), 0);
  const valued = lines.reduce((s, l) => s + l.value, 0);
  const yearAgo = new Date(); yearAgo.setFullYear(yearAgo.getFullYear() - 1);
  const fxOf = (id: string) => { const e = state.brokerEnvelopes.find((x) => x.id === id); return e?.currency === 'USD' && e.fxRate ? e.fxRate : 1; };
  const received = (state.dividends ?? []).filter((d) => d.date > yearAgo.toISOString().slice(0, 10)).reduce((s, d) => s + d.amount / fxOf(d.envelopeId), 0);
  const next = rows[0];
  const months = [...new Set(rows.map((r) => r.date.slice(0, 7)))];
  return (
    <div>
      <div className="num grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="rounded-lg bg-bg-hover px-3 py-2"><div className="text-xs text-ink-muted">Prochain détachement (estimé)</div>
          <div className="text-[16px] font-semibold text-ink">{next ? `vers le ${dayLabel(next.date)} · ${next.eur === null ? '—' : eur(next.eur)}` : '—'}</div>
          <div className="truncate text-xs text-ink-muted">{next?.name ?? 'rien de prévu'}</div></div>
        <div className="rounded-lg bg-bg-hover px-3 py-2" title="Somme des versements estimés sur les 12 prochains mois ÷ valeur de tes lignes (hors assurance vie et PER)"><div className="text-xs text-ink-muted">Estimé sur 12 mois</div>
          <div className="text-[16px] font-semibold text-gain">{eur(total)}</div>
          <div className="text-xs text-ink-muted">rendement {valued > 0 ? `${fr((total / valued) * 100, 2)}\u00a0%` : '—'} de tes titres</div></div>
        <div className="rounded-lg bg-bg-hover px-3 py-2" title="Dividendes notés dans l’appli (montants nets reçus) sur les 12 derniers mois"><div className="text-xs text-ink-muted">Reçus sur 12 mois</div>
          <div className="text-[16px] font-semibold text-ink">{eur(received)}</div>
          <div className="text-xs text-ink-muted">notés dans l’appli</div></div>
      </div>
      {!rows.length ? <p className="mt-3 text-[13px] text-ink-muted">Aucun dividende versé par tes lignes ces 12 derniers mois : rien à prévoir pour l’instant.</p> : (
        <div className="mt-3 space-y-3">
          {months.map((m) => {
            const list = rows.filter((r) => r.date.startsWith(m));
            return (
              <div key={m}>
                <div className="flex items-baseline justify-between text-[13px]"><span className="font-semibold text-ink">{MONTHS[Number(m.slice(5, 7)) - 1]} {m.slice(0, 4)}</span><span className="num font-semibold text-gain">{eur(list.reduce((s, r) => s + (r.eur ?? 0), 0))}</span></div>
                <ul className="mt-1 divide-y divide-line-soft rounded-lg border border-line">
                  {list.map((r) => (
                    <li key={`${r.ticker}-${r.envelopeId}-${r.date}`}>
                      <button onClick={() => onOpen(`${r.envelopeId}|${r.ticker}`)} title="Ouvrir la fiche du dividende" className="num grid w-full grid-cols-[70px_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-left text-[13px] hover:bg-bg-hover">
                        <span className="text-ink-muted">vers {dayLabel(r.date)}</span>
                        <span className="min-w-0"><span className="block truncate text-ink">{r.name}</span><span className="text-xs text-ink-muted">{r.qty.toLocaleString('fr-FR')} × {fr(r.perShare, 2)} {r.currency === 'USD' ? '$' : '€'} par action</span></span>
                        <span className="font-semibold text-ink">{r.eur === null ? '—' : eur(r.eur)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      <p className="mt-2 text-xs text-ink-muted">Dates et montants estimés : les versements des 12 derniers mois reconduits un an plus tard, avec tes actions d’aujourd’hui. Une société peut changer la date, le montant ou supprimer son dividende.</p>
    </div>
  );
}
