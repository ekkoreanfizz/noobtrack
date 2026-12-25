import { useState } from 'react';
import { RefreshCw, Check, AlertTriangle, CloudOff, ArrowRight } from 'lucide-react';
import type { AppState } from '@/types';
import { Panel } from '@/components/ui';
import { applyRatesToState, perCaps, stateDifferences, useRates, type RateChange, type Rates } from '@/rates';
import { FIRST, fr } from '@/format';

const date = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '—');
const eur = (v: number) => `${v.toLocaleString('fr-FR')}\u00a0€`;
const pct = (v: number) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}\u00a0%`;
const REPO = 'https://github.com/ekkoreanfizz/noobtrack-taux';

function rows(r: Rates) {
  const y = new Date().getFullYear();
  const caps = perCaps(r, y);
  const nextCaps = perCaps(r, y + 1);
  return [
    { name: 'Barème de l’impôt sur le revenu', source: r.impot.source, value: r.impot.brackets.map((b) => fr(b.rate, 0)).join(' / ') + '\u00a0%', since: `barème ${r.impot.year}`, next: r.impot.nextRevision },
    { name: 'Prélèvements sociaux', source: r.prelevementsSociaux.source, value: `${pct(r.prelevementsSociaux.general)} (${pct(r.prelevementsSociaux.assuranceVieFoncier)} assurance vie, foncier)`, since: date(r.prelevementsSociaux.since), next: '—' },
    { name: 'Flat tax (PFU)', source: `${pct(r.prelevementsSociaux.pfuImpot)} d’impôt + prélèvements sociaux`, value: pct(r.prelevementsSociaux.pfuImpot + r.prelevementsSociaux.general), since: date(r.prelevementsSociaux.since), next: '—' },
    { name: 'Livret A et LDDS', source: r.livrets.source, value: pct(r.livrets.livretA.rate), since: date(r.livrets.livretA.since), next: date(r.livrets.nextRevision) },
    { name: 'LEP', source: r.livrets.source, value: pct(r.livrets.lep.rate), since: date(r.livrets.lep.since), next: date(r.livrets.nextRevision) },
    { name: `Plafond PER ${y}`, source: '10 % des revenus de l’année précédente, selon le PASS', value: `${eur(caps.min)} à ${eur(caps.max)}`, since: `${y}`, next: `${y + 1} : ${eur(nextCaps.min)} à ${eur(nextCaps.max)}${nextCaps.estimated ? ' (estimé)' : ''}` },
    { name: 'Dons aide aux personnes', source: `Réduction de ${fr(r.dons.aidePersonnes.rate, 0)}\u00a0%`, value: `plafond ${eur(r.dons.aidePersonnes.cap)}`, since: `${r.impot.year}`, next: r.impot.nextRevision },
    { name: 'Taxe sur les transactions (TTF)', source: `Liste officielle ${r.ttf.year} · ${r.ttf.count} sociétés`, value: pct(r.ttf.rate), since: `01/01/${r.ttf.year}`, next: r.ttf.nextRevision },
  ];
}

function ChangeList({ items }: { items: RateChange[] }) {
  return (
    <ul className="mt-2 space-y-1 text-xs">
      {items.map((c) => (
        <li key={c.label} className="flex flex-wrap items-center gap-x-2 num">
          <span className="font-medium text-ink">{c.label}</span>
          <span className="text-ink-faint line-through">{c.before}</span>
          <ArrowRight size={12} className="text-ink-faint" />
          <span className="text-ink">{c.after}</span>
        </li>
      ))}
    </ul>
  );
}

/** Réglages → Taux et barèmes: official values, automatic check, updates to validate. */
export default function RatesPanel({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const rates = useRates();
  const [busy, setBusy] = useState(false);
  const stale = stateDifferences(state, rates.applied);
  const checked = rates.checkedAt ? new Date(rates.checkedAt).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(...FIRST) : null;

  const applyUpdate = async () => {
    setBusy(true);
    try {
      const r = await rates.accept();
      if (r) set((p) => applyRatesToState(p, r));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="Taux et barèmes"
      subtitle="L’appli vérifie elle-même les taux officiels et te propose les nouveautés. Rien ne change sans ton accord."
      bodyClass="p-5"
      right={
        <button onClick={() => void rates.check()} disabled={rates.status === 'checking'} className="btn-ghost text-xs inline-flex items-center gap-1.5">
          <RefreshCw size={13} className={rates.status === 'checking' ? 'animate-spin' : ''} /> Vérifier maintenant
        </button>
      }
    >
      {rates.hasUpdate && (
        <div className="rounded-lg border border-accent-amber/40 bg-accent-amber/10 p-3 mb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">
              {rates.changes.length ? `${rates.changes.length} nouveauté${rates.changes.length > 1 ? 's' : ''} à valider` : 'Taux revérifiés, aucune valeur ne change'}
              <span className="font-normal text-ink-faint"> · fichier du {date(rates.remote?.verifiedAt)}</span>
            </span>
            <button onClick={() => void applyUpdate()} disabled={busy} className="btn-primary text-xs">
              {rates.changes.length ? 'Appliquer' : 'OK'}
            </button>
          </div>
          {rates.changes.length > 0 && <ChangeList items={rates.changes} />}
        </div>
      )}

      {!rates.hasUpdate && stale.length > 0 && (
        <div className="rounded-lg border border-accent-amber/40 bg-accent-amber/10 p-3 mb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">Tes données ne suivent pas encore les taux officiels</span>
            <button onClick={() => set((p) => applyRatesToState(p, rates.applied))} className="btn-primary text-xs">Mettre à jour mes données</button>
          </div>
          <ChangeList items={stale} />
          <p className="text-[11px] text-ink-faint mt-2">Seuls les livrets réglementés et les paramètres du simulateur changent. Un taux que tu as négocié (livret boosté, PEL) n’est pas touché.</p>
        </div>
      )}

      {rates.overdue.map((o) => (
        <div key={o} className="flex items-center gap-2 text-xs text-accent-amber mb-2"><AlertTriangle size={13} /> {o} : la vérification automatique s’en occupe.</div>
      ))}

      {rates.status === 'offline' && (
        <div className="flex items-center gap-2 text-xs text-ink-faint mb-3">
          <CloudOff size={13} /> Vérification impossible pour l’instant ({rates.error}). Les taux en place restent utilisés.
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-faint border-b border-line">
              <th className="py-2 pr-3 font-normal">Taux</th><th className="py-2 pr-3 font-normal">Valeur</th>
              <th className="py-2 pr-3 font-normal">En vigueur depuis</th><th className="py-2 font-normal">Prochaine révision</th>
            </tr>
          </thead>
          <tbody>
            {rows(rates.applied).map((r) => (
              <tr key={r.name} className="border-b border-line last:border-0 align-top">
                <td className="py-2.5 pr-3"><div className="font-medium text-ink">{r.name}</div><div className="text-xs text-ink-faint">{r.source}</div></td>
                <td className="py-2.5 pr-3 num text-ink">{r.value}</td>
                <td className="py-2.5 pr-3 num text-ink-faint">{r.since}</td>
                <td className="py-2.5 num text-ink-faint">{r.next}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-3 text-xs text-ink-faint">
        {!rates.hasUpdate && !stale.length && rates.status !== 'offline' && (
          <span className="inline-flex items-center gap-1 text-brand font-medium"><Check size={13} /> À jour</span>
        )}
        <span>Valeurs du {date(rates.applied.verifiedAt)}</span>
        {checked && <span>Dernière vérification : {checked}</span>}
        <a href={REPO} target="_blank" rel="noreferrer" className="underline hover:text-ink">Fichier des taux et sources</a>
      </div>
    </Panel>
  );
}
