import type { UpdateStage } from '@/update';

/** Where the update stands, on one line and one bar. Only the download has a percentage: the rest is too short to be measured. */
export default function UpdateProgress({ stage, version }: { stage: UpdateStage; version: string | null }) {
  const pct = stage.size > 0 ? Math.min(100, Math.floor((stage.got / stage.size) * 100)) : 0;
  const downloading = stage.step === 'download';
  const word = downloading ? `${pct}\u00a0%` : stage.step === 'install' ? 'Installation…' : 'Redémarrage…';
  return (
    <div className="w-full text-[13px] text-ink">
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-semibold">Mise à jour vers Noobitracker {version}</span>
        <span className="tabular-nums">{word}</span>
      </div>
      <div role="progressbar" aria-label="Avancée de la mise à jour" aria-valuemin={0} aria-valuemax={100} aria-valuenow={downloading ? pct : undefined} aria-valuetext={word} className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand/20">
        <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${downloading ? pct : 100}%` }} />
      </div>
    </div>
  );
}
