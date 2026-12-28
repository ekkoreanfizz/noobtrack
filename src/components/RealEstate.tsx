import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppState, RealEstateAsset } from '@/types';
import { isoLocal } from '@/format';
import { Modal } from '@/components/ui';
import { QUICK_ACTION_EVENT } from '@/components/Sidebar';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import LoanSchedule from '@/components/LoanSchedule';
import AddProperty from '@/components/realestate/AddProperty';
import AssetDetail from '@/components/realestate/AssetDetail';
import AssetTile from '@/components/realestate/AssetTile';
import LoanChangeWindow from '@/components/realestate/LoanChangeWindow';
import PropertyForm from '@/components/realestate/PropertyForm';
import RealEstateHero from '@/components/realestate/RealEstateHero';
import { changeLoan, undoLoanChange } from '@/loanChange';
import { calm } from '@/motion';
import { offerUndo } from '@/undo';
import { useGlide } from '@/useGlide';

type Shown = { what: 'add' } | { what: 'edit' | 'fix' | 'delete' | 'schedule' | 'loan'; id: string } | null;

/** « Immobilier »: each property is a drawing that fills up as it becomes the user's; a click opens its detail below. */
export default function RealEstate({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const day = isoLocal();
  const today = useMemo(() => new Date(`${day}T12:00:00`), [day]);
  const assets = state.realEstateAssets ?? [];
  const [openId, setOpenId] = useState<string | null>(assets[0]?.id ?? null);
  const [shown, setShown] = useState<Shown>(null);
  const tiles = useRef<HTMLDivElement>(null), detail = useRef<HTMLDivElement>(null);
  useGlide(tiles, assets.map((a) => a.id).join());
  useEffect(() => {
    const on = (e: Event) => { if ((e as CustomEvent).detail === 'addProperty') { e.preventDefault(); setShown({ what: 'add' }); } };
    window.addEventListener(QUICK_ACTION_EVENT, on);
    return () => window.removeEventListener(QUICK_ACTION_EVENT, on);
  }, []);

  const close = () => setShown(null);
  const target = shown && 'id' in shown ? assets.find((a) => a.id === shown.id) : undefined;
  const opened = assets.find((a) => a.id === openId);
  /** Writes one property; `said`: what the bar at the bottom says, with « Annuler ». */
  const put = (a: RealEstateAsset, said?: string) => {
    const before = state;
    set((p) => ({ ...p, realEstateAssets: p.realEstateAssets.map((x) => (x.id === a.id ? a : x)) }));
    if (said) offerUndo(said, before);
  };
  const open = (id: string) => {
    setOpenId(openId === id ? null : id);
    if (openId !== id) requestAnimationFrame(() => {
      const top = detail.current?.getBoundingClientRect().top ?? 0;
      if (top > window.innerHeight * 0.75) detail.current?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' });
    });
  };
  const add = () => setShown({ what: 'add' });

  return (
    <div className="mx-auto flex max-w-page flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[22px] font-semibold text-ink">Immobilier</h1>
        <button onClick={add} className="btn-primary rounded-full py-1.5 text-[13px]">+ Ajouter un bien</button>
      </div>

      {assets.length > 0 ? <RealEstateHero assets={assets} today={today} /> : (
        <section className={`${DASH_FRAME} px-6 py-10 text-center`}>
          <p className="text-ink">Aucun bien pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">Ajoute ta résidence principale ou un bien locatif : avec les infos du crédit, ce qui reste à rembourser se calcule tout seul chaque mois.</p>
          <button onClick={add} className="btn-primary mt-4">+ Ajouter un bien</button>
        </section>
      )}

      {/* One property: its drawing beside its detail instead of a whole row for it. */}
      <div className={assets.length === 1 ? 'grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]' : 'contents'}>
      <div ref={tiles} className="relative grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(250px,100%),1fr))]">
        {assets.map((a) => <AssetTile key={a.id} a={a} today={today} open={a.id === openId} onOpen={() => open(a.id)} />)}
      </div>

      <div ref={detail} className="grid">
        {opened && (
          <AssetDetail key={opened.id} a={opened} today={today} onValue={(v) => put({ ...opened, estimatedValue: v, valueDate: day })}
            onEdit={(fix) => setShown({ what: fix ? 'fix' : 'edit', id: opened.id })} onDelete={() => setShown({ what: 'delete', id: opened.id })} onSchedule={() => setShown({ what: 'schedule', id: opened.id })}
            onLoanChange={() => setShown({ what: 'loan', id: opened.id })} onLoanBack={() => put(undoLoanChange(opened, today), 'Changement de prêt retiré')} />
        )}
      </div>
      </div>

      {shown?.what === 'add' && <AddProperty today={today} onClose={close} onAdd={(a) => { set((p) => ({ ...p, realEstateAssets: [...(p.realEstateAssets ?? []), a] })); setOpenId(a.id); close(); }} />}
      {target && (shown?.what === 'edit' || shown?.what === 'fix') && <PropertyForm asset={target} fixCredit={shown.what === 'fix'} today={today} onClose={close} onSave={(a) => { put(a); close(); }} />}
      {target && shown?.what === 'loan' && <LoanChangeWindow a={target} today={today} onClose={close} onSave={(c) => { put(changeLoan(target, c, today), 'Nouveau prêt enregistré'); close(); }} />}
      <Modal side open={!!target && shown?.what === 'schedule'} onClose={close} title={`${target?.name} · échéancier du crédit`} maxWidth="max-w-2xl">
        {target && <LoanSchedule asset={target} today={today} inWindow />}
      </Modal>
      <Modal open={!!target && shown?.what === 'delete'} onClose={close} title="Supprimer le bien" maxWidth="max-w-sm">
        {target && (
          <div>
            <p className="text-sm text-ink">Supprimer « <strong>{target.name}</strong> » ? Son crédit et son loyer disparaîtront aussi du Budget.</p>
            <p className="mt-1.5 text-xs text-ink-muted">{'Tu l’as vendu\u00a0? Après avoir noté l’argent sur un livret ou un compte, ouvre ses mouvements (ou son historique), menu «\u00a0⋯\u00a0», et choisis «\u00a0Argent déjà à toi\u00a0»\u00a0: il ne comptera pas comme de l’épargne nouvelle.'}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={close} className="btn-ghost">Annuler</button>
              <button onClick={() => {
                const before = state;
                set((p) => ({ ...p, realEstateAssets: p.realEstateAssets.filter((x) => x.id !== target.id) }));
                offerUndo(`${target.name} supprimé`, before);
                setOpenId(assets.find((x) => x.id !== target.id)?.id ?? null);
                close();
              }} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
