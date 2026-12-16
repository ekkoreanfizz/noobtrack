import type { Reading } from '@/priceStats';
import { fr } from '@/format';
import { dayLabel, pctS, toneOf } from '@/components/analysis/fmt';

/** The five facts of a big move and the fixed-rule sentence. */
export default function TechReading({ r }: { r: Reading }) {
  const bad = 'text-accent-red', good = 'text-gain';
  const cells: { label: string; value: string; cls: string; title: string }[] = [
    { label: 'Moyenne 20 jours', value: r.sma20 ?? '—', cls: r.sma20?.includes('dessous') ? bad : r.sma20 ? good : 'text-ink', title: 'Le cours de clôture face à la moyenne des 20 dernières séances (tendance courte)' },
    { label: 'Moyenne 50 jours', value: r.sma50 ?? '—', cls: r.sma50 === 'en dessous' ? bad : r.sma50 ? good : 'text-ink', title: 'Le cours face à la moyenne des 50 dernières séances (tendance de fond)' },
    { label: 'Plus bas / haut de 20 séances', value: r.broke ? `${r.broke} cassé (${fr(r.level ?? 0, 2)})` : 'non cassé', cls: r.broke === 'plus bas' ? bad : r.broke ? good : 'text-ink', title: 'La clôture passe-t-elle sous le plus bas (ou au-dessus du plus haut) des 20 séances d’avant ?' },
    { label: 'RSI 14 jours', value: r.rsi === null ? '—' : `${fr(r.rsi, 0)}${r.rsi <= 30 ? ' · proche de « survendu »' : r.rsi >= 70 ? ' · proche de « suracheté »' : ''}`, cls: 'text-ink', title: 'De 0 à 100 : sous 30, le titre a beaucoup baissé en peu de temps (survendu) ; au-dessus de 70, beaucoup monté (suracheté)' },
    { label: 'Volume', value: r.volumeRatio === null ? 'inconnu' : `× ${fr(r.volumeRatio, 1)} sa moyenne`, cls: 'text-ink', title: 'Nombre de titres échangés ce jour-là, comparé à la moyenne des 20 séances d’avant' },
  ];
  return (
    <div className="mt-3 border-t border-line pt-3">
      <h3 className="text-[15px] font-semibold text-ink">Lecture technique du {dayLabel(r.date, true)} <span className={toneOf(r.pct)}>({pctS(r.pct)})</span></h3>
      <div className="mt-2 grid gap-2 sm:grid-cols-5">
        {cells.map((c) => <div key={c.label} title={c.title} className="rounded-lg bg-bg-hover px-3 py-2 text-xs text-ink-muted">{c.label}<b className={`mt-0.5 block text-[13px] ${c.cls}`}>{c.value}</b></div>)}
      </div>
      <p className="mt-2 rounded-lg bg-warn-bg px-3 py-2 text-[13.5px] text-ink">{r.sentence}</p>
      <p className="mt-1.5 text-[11.5px] text-ink-faint" title="Gros mouvement : au moins 3 % en une séance et deux fois le mouvement habituel du titre. La phrase vient de règles fixes : cassure d’un plus bas ou d’un plus haut de 20 séances, passage de la moyenne 20 jours, position face à la moyenne 50 jours, RSI sous 30 ou au-dessus de 70, volume 1,5 fois sa moyenne.">Calculé avec l’historique Yahoo Finance, selon des règles fixes (affichées au survol). Ni avis, ni conseil.</p>
    </div>
  );
}
