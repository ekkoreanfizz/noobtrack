import { useState } from 'react';
import type { ProfessionalStatus } from '@/types';
import { eur0 } from '@/format';
import { unusedYears, type perCapFor } from '@/taxReview';

const toNum = (v: string) => Number(v.replace(/\s/g, '').replace(',', '.')) || 0;

/** Where the PER cap comes from: floor or 10 % of the income, plus the caps left unused in the past years; or the notice's figure. */
export default function PerCap({ year, info, status, notice, setNotice, unused, setUnused }: {
  year: number; info: ReturnType<typeof perCapFor>; status: ProfessionalStatus; notice: string; setNotice: (v: string) => void; unused?: Record<string, number>; setUnused: (v: Record<string, number>) => void;
}) {
  const years = unusedYears(year);
  const [open, setOpen] = useState<'' | 'notice' | 'unused'>(notice ? 'notice' : info.unused ? 'unused' : '');
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(years.map((y) => [String(y), unused?.[y] ? String(unused[String(y)]).replace('.', ',') : ''])));
  const write = (y: number, v: string) => {
    const next: Record<string, string> = { ...typed, [y]: v.replace(/[^\d.,\s]/g, '') };
    setTyped(next); setUnused(Object.fromEntries(years.map((x): [string, number] => [String(x), toNum(next[String(x)])]).filter(([, n]) => n > 0)));
  };
  const link = 'text-xs font-medium text-brand hover:underline';
  const why = info.tenth < info.min ? `le minimum légal, car 10\u00a0% de ton revenu après frais font ${eur0(info.tenth)}` : info.tenth > info.max ? 'le maximum légal' : '10\u00a0% de ton revenu après frais';
  return (
    <div className="num text-xs text-ink-muted">
      {info.estimated && <p>{eur0(info.cap - info.unused)} : {why}.{info.unused > 0 ? ` Plus ${eur0(info.unused)} non utilisés les années d’avant.` : ''}{status !== 'salarie' ? ' Indépendant : ton plafond suit d’autres règles, non calculées ici.' : ''}</p>}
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
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {open !== 'unused' && !notice && <button type="button" onClick={() => setOpen('unused')} className={link}>Ajouter mes plafonds non utilisés</button>}
        {open !== 'notice' && <button type="button" onClick={() => setOpen('notice')} className={link}>Mettre le plafond de mon avis d’impôt</button>}
      </div>
    </div>
  );
}
