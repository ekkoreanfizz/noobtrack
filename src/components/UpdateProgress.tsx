/** Where an update stands: only the download is measured (bytes received), the other steps are just named. */
export type UpdateStep = 'download' | 'check' | 'install' | 'restart';
export interface UpdateStage { step: UpdateStep; got?: number; size?: number }

const STEPS: { key: UpdateStep; label: string }[] = [
  { key: 'download', label: 'Téléchargement' }, { key: 'check', label: 'Contrôle' }, { key: 'install', label: 'Installation' }, { key: 'restart', label: 'Redémarrage' },
];
const mo = (n: number) => Math.round(n / 1e6);

export default function UpdateProgress({ stage }: { stage: UpdateStage }) {
  const at = STEPS.findIndex((s) => s.key === stage.step), { got = 0, size = 0 } = stage;
  const part = size > 0 ? Math.min(1, got / size) : 0;
  return (
    <div className="w-full">
      <div className="flex gap-4" role="progressbar" aria-label="Avancée de la mise à jour" aria-valuetext={STEPS[at].label}>
        {STEPS.map((s, i) => (
          <div key={s.key} className="min-w-0" style={{ flex: i === 0 ? 5 : 1 }}>
            <div className="h-1.5 overflow-hidden rounded-full bg-brand/20">
              <div className={`h-full rounded-full bg-brand transition-[width] duration-300 ${i === at && i > 0 ? 'animate-pulse' : ''}`} style={{ width: i < at || (i === at && i > 0) ? '100%' : i === at ? `${part * 100}%` : '0%' }} />
            </div>
            <div className={`mt-1.5 flex justify-between gap-2 whitespace-nowrap text-[12px] ${i === at ? 'font-semibold text-ink' : 'text-ink-muted'}`}>
              <span>{s.label}{i < at ? ' ✓' : ''}</span>
              {i === 0 && at === 0 && size > 0 && <span className="font-normal tabular-nums">{mo(got)} sur {mo(size)} Mo · {Math.floor(part * 100)}{'\u00a0%'}</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
