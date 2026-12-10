import { useState } from 'react';
import { Plus, X, Check, AlertTriangle } from 'lucide-react';
import type { HoldingType } from '@/types';
import {
  COUNTRIES, INDEX_PRESETS, SECTORS, UNKNOWN, presetById, presetExposure, presetForIsin, presetForName, isFund,
  type Exposure, type Weights,
} from '@/exposure';
import { fr } from '@/format';
import { DecimalInput } from '@/components/ui';

export interface ExposureDraft {
  type: HoldingType;
  sector: string;
  country: string;
  exposure?: Exposure;
}

const TYPES: { value: HoldingType; label: string }[] = [
  { value: 'Action', label: 'Action' },
  { value: 'ETF', label: 'ETF' },
  { value: 'Fonds', label: 'Fonds / OPCVM' },
  { value: 'SCPI', label: 'SCPI' },
  { value: 'Obligation', label: 'Obligation' },
];

const fmtDate = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '');
const sum = (w: Weights) => Object.values(w).reduce((a, v) => a + (Number.isFinite(v) ? v : 0), 0);

/** Sector and country of a share, or composition of an ETF / fund. */
export default function ExposureEditor({ value, onChange, isin, name, compact = false }: {
  value: ExposureDraft;
  onChange: (v: ExposureDraft) => void;
  isin?: string;
  /** Fund name: recognises the index when the ISIN is unknown. */
  name?: string;
  /** In the order form: no detailed editor, only the pre-fill. */
  compact?: boolean;
}) {
  const [axis, setAxis] = useState<'sectors' | 'countries'>('sectors');
  const fund = isFund({ type: value.type });
  const byIsin = presetForIsin(isin);
  const matched = byIsin ?? presetForName(name);
  const exp = value.exposure;
  const setExp = (e: Exposure | undefined) => onChange({ ...value, exposure: e });

  const applyPreset = (id: string) => {
    if (id === '') return setExp(undefined);
    if (id === 'custom') return setExp({ sectors: {}, countries: {}, source: 'Saisie manuelle' });
    const p = presetById(id);
    if (p) setExp(presetExposure(p));
  };

  const editWeights = (w: Weights) => {
    if (!exp) return;
    const p = presetById(exp.presetId);
    const source = p ? `${p.source} (modifié)` : exp.source ?? 'Saisie manuelle';
    setExp({ ...exp, [axis]: w, source });
  };

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="label-cap block mb-1.5">Type</span>
        <select value={value.type} onChange={(e) => onChange({ ...value, type: e.target.value as HoldingType })} className="input-base w-full">
          {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </label>

      {!fund && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="label-cap block mb-1.5">Secteur</span>
            <select value={value.sector} onChange={(e) => onChange({ ...value, sector: e.target.value })} className="input-base w-full">
              <option value="">—</option>
              {SECTORS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label-cap block mb-1.5">Pays de l'entreprise</span>
            <select value={value.country} onChange={(e) => onChange({ ...value, country: e.target.value })} className="input-base w-full">
              <option value="">—</option>
              {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>
      )}

      {fund && (
        <div className="space-y-2">
          <label className="block">
            <span className="label-cap block mb-1.5">Composition</span>
            <select
              value={exp ? (exp.presetId ?? 'custom') : ''}
              onChange={(e) => applyPreset(e.target.value)}
              className="input-base w-full"
            >
              <option value="">{matched ? `Automatique : ${matched.label} (${byIsin ? 'ISIN reconnu' : 'reconnu d’après le nom'})` : 'Non renseignée'}</option>
              {INDEX_PRESETS.map((p) => <option key={p.id} value={p.id}>Indice {p.label}</option>)}
              <option value="custom">Saisie manuelle</option>
            </select>
          </label>
          {!exp && matched && (
            <p className="text-xs text-ink-muted">
              Répartition de l'indice {matched.label} au {fmtDate(matched.asOf)} ({matched.source}).
            </p>
          )}
          {!exp && !matched && (
            <p className="text-xs text-ink-muted">
              ISIN non reconnu : choisissez l'indice suivi par le fonds, ou saisissez sa composition. Sans composition, la ligne compte en « {UNKNOWN} ».
            </p>
          )}
          {exp && (
            <p className="text-xs text-ink-muted">
              {exp.source}{exp.asOf ? ` · au ${fmtDate(exp.asOf)}` : ''}
              {presetById(exp.presetId)?.note && <span className="block mt-0.5">{presetById(exp.presetId)!.note}</span>}
              {presetById(exp.presetId)?.caveat && (
                <span className="block text-accent-amber mt-0.5">{presetById(exp.presetId)!.caveat}</span>
              )}
            </p>
          )}

          {exp && !compact && (
            <div className="rounded-lg border border-line">
              <div className="flex border-b border-line text-xs">
                {(['sectors', 'countries'] as const).map((a) => (
                  <button key={a} type="button" onClick={() => setAxis(a)}
                    className={`flex-1 py-2 font-medium transition ${axis === a ? 'text-ink border-b-2 border-brand -mb-px' : 'text-ink-faint hover:text-ink'}`}>
                    {a === 'sectors' ? 'Secteurs' : 'Pays'}
                  </button>
                ))}
              </div>
              <WeightsTable
                weights={exp[axis]}
                options={axis === 'sectors' ? [...SECTORS] : [...COUNTRIES]}
                onChange={editWeights}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function WeightsTable({ weights, options, onChange }: { weights: Weights; options: string[]; onChange: (w: Weights) => void }) {
  const rows = Object.entries(weights).filter(([k]) => k !== UNKNOWN).sort((a, b) => b[1] - a[1]);
  const total = sum(Object.fromEntries(rows));
  const free = options.filter((o) => !(o in weights));
  const ok = Math.abs(total - 100) < 0.5;

  const setRow = (oldName: string, name: string, v: number) => {
    const next: Weights = {};
    for (const [k, w] of rows) next[k === oldName ? name : k] = k === oldName ? v : w;
    onChange(next);
  };
  const remove = (name: string) => onChange(Object.fromEntries(rows.filter(([k]) => k !== name)));
  const add = () => free[0] && onChange({ ...Object.fromEntries(rows), [free[0]]: Math.max(0, Math.round((100 - total) * 100) / 100) });

  return (
    <div className="p-2">
      <div className="max-h-[220px] overflow-y-auto space-y-1">
        {rows.map(([name, w]) => (
          <div key={name} className="flex items-center gap-2">
            <select value={name} onChange={(e) => setRow(name, e.target.value, w)} className="input-base flex-1 min-w-0 !py-1 text-sm">
              <option value={name}>{name}</option>
              {free.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
            <div className="relative w-24 shrink-0">
              <DecimalInput step="0.01" min="0" max="100" value={w}
                onChange={(e) => setRow(name, name, Math.max(0, Number(e.target.value) || 0))}
                className="input-base w-full !py-1 pr-6 text-right num text-sm" />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-ink-faint">%</span>
            </div>
            <button type="button" onClick={() => remove(name)} className="p-1 text-ink-faint hover:text-accent-red" aria-label={`Retirer ${name}`}>
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between mt-2 gap-2">
        <button type="button" onClick={add} disabled={!free.length} className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline disabled:opacity-40">
          <Plus size={13} /> Ajouter
        </button>
        <span className={`inline-flex items-center gap-1 text-xs num ${ok ? 'text-gain' : 'text-accent-amber'}`}>
          {ok ? <Check size={13} /> : <AlertTriangle size={13} />}
          Total {fr(total, 2)}&nbsp;%
          {!ok && (total < 100
            ? <> · {fr(100 - total, 2)}&nbsp;% en « {UNKNOWN} »</>
            : <> · sera ramené à 100&nbsp;%</>)}
        </span>
      </div>
    </div>
  );
}
