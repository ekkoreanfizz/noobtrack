import { eur } from '@/format';
import type { ScpiPrice } from '@/scpiPrices';

/** Under the value of an SCPI's share: where the number comes from, and the way back to the official one. */
export function OfficialNote({ official, value, onTake }: { official?: ScpiPrice; value: number; onTake: (v: string) => void }) {
  if (!official) return <span className="mt-1 block text-xs text-ink-muted">Prix officiel pas encore lu pour cette SCPI : recopie la valeur affichée dans ton contrat.</span>;
  const day = official.read.split('-').reverse().join('/');
  return (
    <span className="mt-1 block text-xs text-ink-muted">
      {value === official.price ? <>Prix de retrait officiel, lu le {day}. Il se met à jour tout seul ; si ton contrat affiche un autre montant, écris-le ici.</>
        : <>Prix de retrait officiel : {eur(official.price)} (lu le {day}). <button type="button" onClick={(e) => { e.preventDefault(); onTake(String(official.price)); }} className="font-medium text-brand hover:underline">Le reprendre</button></>}
    </span>
  );
}
