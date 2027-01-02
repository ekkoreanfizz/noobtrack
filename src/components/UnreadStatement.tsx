import { useState } from 'react';
import { Check } from 'lucide-react';
import type { Model } from '@/statementMask';

/** Statement the app cannot read: its masked layout, shown whole, that the user can send so that the bank is added. */
export default function UnreadStatement({ model, onClose, onOther }: { model: Model; onClose: () => void; onOther: () => void }) {
  const [bank, setBank] = useState('');
  const [step, setStep] = useState<'ask' | 'sending' | 'sent' | 'failed'>('ask');
  const pages = [...new Set(model.pieces.map((p) => p.page))];

  const send = async () => {
    setStep('sending');
    const ok = await fetch('/api/modele-banque', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bank: bank.trim(), model: model.packed }) })
      .then((r) => r.json()).then((d: { ok?: boolean }) => d.ok === true).catch(() => false);
    setStep(ok ? 'sent' : 'failed');
  };

  if (step === 'sent') return (
    <>
      <div className="flex items-start gap-3 rounded-xl bg-gain/10 px-4 py-3">
        <Check className="mt-0.5 h-4 w-4 shrink-0 text-gain" />
        <p className="text-[13px] text-ink"><b className="font-medium">Envoyé, merci.</b> Si la lecture de {bank.trim()} peut être ajoutée, elle arrivera avec une mise à jour. Garde ton relevé pour l’importer à ce moment-là.</p>
      </div>
      <div className="flex justify-end gap-2"><button onClick={onOther} className="btn-ghost">Autre fichier</button><button onClick={onClose} className="btn-primary">Fermer</button></div>
    </>
  );
  return (
    <>
      <div className="rounded-xl bg-bg-hover px-4 py-3">
        <p className="text-sm font-medium text-ink">L’appli n’arrive pas encore à lire ce relevé</p>
        <p className="mt-1 text-[13px] text-ink-muted">Rien n’a été ajouté à ton budget. Tu peux envoyer ce modèle pour que ta banque soit ajoutée. Les noms et les chiffres y sont remplacés par des X et des 0 ; ton vrai relevé reste sur ton ordinateur.</p>
      </div>
      <label className="flex items-center gap-3 text-[13px] text-ink-muted">Ta banque<input value={bank} maxLength={60} onChange={(e) => setBank(e.target.value)} placeholder="Nom de ta banque" className="input-base flex-1" /></label>
      <div>
        <p className="mb-2 text-[13px] text-ink-muted">Ce qui sera envoyé avec le nom de ta banque, et rien d’autre :</p>
        <div role="group" aria-label="Modèle masqué" tabIndex={0} className="max-h-[calc(42vh/var(--ui-zoom,1))] overflow-y-auto rounded-lg border border-line bg-white">
          {pages.map((page) => {
            const own = model.pieces.filter((p) => p.page === page);
            const top = Math.max(...own.map((p) => p.y)) + 20, height = top - Math.min(...own.map((p) => p.y)) + 20, width = Math.max(595, ...own.map((p) => p.x1 + 10));
            return (
              <svg key={page} viewBox={`0 0 ${width} ${height}`} className="block w-full border-t border-line first:border-t-0" role="img" aria-label={`Page ${page}`}>
                {own.map((p, i) => <text key={i} x={p.x} y={top - p.y} fontSize={8} fill="#404040" {...(p.x1 > p.x ? { textLength: p.x1 - p.x, lengthAdjust: 'spacingAndGlyphs' as const } : {})}>{p.str}</text>)}
              </svg>
            );
          })}
        </div>
      </div>
      {step === 'failed' && <p role="alert" className="rounded-lg bg-accent-red/10 px-3 py-2 text-sm text-accent-red">L’envoi n’a pas marché. Vérifie ta connexion à Internet, puis réessaie.</p>}
      <div className="win-foot justify-end">
        <button onClick={onOther} className="btn-ghost">Ne rien envoyer</button>
        <button onClick={() => void send()} disabled={!bank.trim() || step === 'sending'} className="btn-primary">{step === 'sending' ? 'Envoi…' : 'Envoyer'}</button>
      </div>
    </>
  );
}
