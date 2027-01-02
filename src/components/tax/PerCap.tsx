import { useState } from 'react';
import type { ProfessionalStatus } from '@/types';
import { eur0 } from '@/format';
import { unusedYears, type perCapFor } from '@/taxReview';

const toNum = (v: string) => Number(v.replace(/\s/g, '').replace(',', '.')) || 0;

/** Where the PER cap comes from: floor or 10 % of the income, plus the caps left unused in the past years; or the notice's figure. */
export default function PerCap({ year, info, status, notice, setNotice, unused, setUnused, expires, onFix }: {
  year: number; info: ReturnType<typeof perCapFor>; status: ProfessionalStatus; notice: string; setNotice: (v: string) => void; unused?: Record<string, number>; setUnused: (v: Record<string, number>) => void;
  /** The oldest unused cap that still counts, and its last day. */
  expires?: { plafondDe: number; expireLe: string }; /** To correct last year's income. */ onFix?: () => void;
}) {
  const years = unusedYears(year);
  const [open, setOpen] = useState<'' | 'notice' | 'unused'>(notice ? 'notice' : info.unused ? 'unused' : '');
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(years.map((y) => [String(y), unused?.[y] ? String(unused[String(y)]).replace('.', ',') : ''])));
  const write = (y: number, v: string) => {
    const next: Record<string, string> = { ...typed, [y]: v.replace(/[^\d.,\s]/g, '') };
    setTyped(next); setUnused(Object.fromEntries(years.map((x): [string, number] => [String(x), toNum(next[String(x)])]).filter(([, n]) => n > 0)));
  };
  const link = 'text-xs font-medium text-brand hover:underline';
  const why = info.tenth < info.min ? `le minimum légal, car 10\u00a0% de ton revenu ${info.basisYear} après frais font ${eur0(info.tenth)}` : info.tenth > info.max ? 'le maximum légal' : `10\u00a0% de ton revenu ${info.basisYear} après frais`;
  return (
    <div className="num text-xs text-ink-muted">
      {info.estimated && <p>{eur0(info.cap - info.unused)} : {why}.{info.unused > 0 ? ` Plus ${eur0(info.unused)} non utilisés les années d’avant.` : ''}{status !== 'salarie' ? ' Indépendant : ton plafond suit d’autres règles, non calculées ici.' : ''}</p>}
      {info.estimated && info.doubtful && (
        <p className="mt-2 rounded-lg bg-bg-card px-3 py-2 text-ink">Ton revenu {info.basisYear} est noté à {eur0(info.basis)} : est-ce un seul mois ? Ce plafond a besoin de toute l’année.{' '}
          {onFix && <button type="button" onClick={onFix} className={link}>Corriger dans ma déclaration</button>}</p>
      )}
      {open === 'notice' ? (
        <label className="mt-2 block"><span className="mb-1 block">Plafond pour tes versements de {year}, indiqué sur ton avis (rubrique épargne retraite), années d’avant comprises</span>
          <input inputMode="decimal" value={notice} onChange={(e) => setNotice(e.target.value)} placeholder="ex. 12 500" aria-label="Plafond PER de l’avis d’impôt" className="input-base num w-full text-right" /></label>
      ) : open === 'unused' && (
        <div className="mt-2">
          <span className="mb-1 block">Plafonds non utilisés, d’après ton dernier avis d’impôt (moins tes versements faits depuis)</span>
          <div className="grid grid-cols-3 gap-2">{years.map((y) => (
            <label key={y} className="block"><span className="mb-1 block">{y}</span>
              <input inputMode="decimal" value={typed[y]} onChange={(e) => write(y, e.target.value)} placeholder="0" aria-label={`Plafond PER non utilisé de ${y}`} className="input-base num w-full text-right" /></label>
          ))}</div>
          {expires && <p className="mt-1">Celui de {expires.plafondDe} est perdu après le {expires.expireLe.split('-').reverse().join('/')}.</p>}
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {open !== 'unused' && !notice && <button type="button" onClick={() => setOpen('unused')} className={link}>Ajouter mes plafonds non utilisés</button>}
        {open !== 'notice' && <button type="button" onClick={() => setOpen('notice')} className={link}>Mettre le plafond de mon avis d’impôt</button>}
      </div>
    </div>
  );
}
