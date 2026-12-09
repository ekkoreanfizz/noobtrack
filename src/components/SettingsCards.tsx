import { useEffect, useRef, useState } from 'react';
import type { AppState, BrokerFeeProfile } from '@/types';
import { eur, eur0, uid } from '@/format';
import { Modal, RowMenu } from '@/components/ui';
import { BACKUP_EVENT, clearAllLocalData, daysSinceBackup, exportBackup, importBackup, REMIND_DAYS_KEY, remindDays } from '@/backup';
import { brokerFee, feeSummary } from '@/fees';
import { downloadOperationsCsv } from '@/csvExport';
import { FILE_MIRROR_EVENT, fileMirror } from '@/fileStore';

const card = 'rounded-xl border border-line bg-bg-card px-5 py-5 sm:px-6';
const btn = 'rounded-lg border border-line bg-bg-card px-3.5 py-2 text-[13px] font-medium text-ink hover:bg-bg-hover';
const toNum = (v: string) => Math.max(0, Number(String(v).replace(/\s/g, '').replace(',', '.')) || 0);
const n = (v?: number) => (v ? String(+v.toFixed(2)).replace('.', ',') : '');

// ── Sauvegarde ─────────────────────────────────────────────────────────────
export function BackupCard() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [age, setAge] = useState(daysSinceBackup);
  const [every, setEvery] = useState(remindDays);
  const [pending, setPending] = useState<File | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    const on = () => setAge(daysSinceBackup());
    window.addEventListener(BACKUP_EVENT, on);
    return () => window.removeEventListener(BACKUP_EVENT, on);
  }, []);
  const [mirror, setMirror] = useState(fileMirror);
  useEffect(() => {
    const on = () => setMirror(fileMirror ? { ...fileMirror } : null);
    window.addEventListener(FILE_MIRROR_EVENT, on);
    return () => window.removeEventListener(FILE_MIRROR_EVENT, on);
  }, []);
  const late = every > 0 && age.days >= every;
  const label = age.never ? `Aucune sauvegarde pour l’instant` : age.days === 0 ? 'Dernière sauvegarde aujourd’hui' : `Dernière sauvegarde il y a ${age.days} jour${age.days > 1 ? 's' : ''}`;
  const restore = async () => {
    if (!pending) return;
    try {
      const count = await importBackup(pending);
      setMsg({ ok: true, text: `${count} élément${count > 1 ? 's' : ''} restauré${count > 1 ? 's' : ''}. Rechargement…` });
      setTimeout(() => window.location.reload(), 600);
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Échec de la restauration.' });
    } finally {
      setPending(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  return (
    <section className={card}>
      <h2 className="text-[15px] font-semibold text-ink">Sauvegarde</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">Tes données ne vivent que dans ce navigateur. Garde une copie : changer d’ordinateur ou vider le navigateur efface tout le reste.</p>
      <div className={`mt-3.5 rounded-lg px-3.5 py-3 text-[13px] ${late || age.never ? 'bg-warn-bg' : 'bg-bg-hover'}`}>
        <strong className={late || age.never ? 'text-accent-amber' : 'text-ink'}>{label}</strong>
      </div>
      {mirror && (
        <p className="mt-2.5 text-[13px] text-ink-muted">
          Copie automatique sur ce PC, à chaque changement : <span className="break-all text-ink">{mirror.folder}</span>
          {mirror.savedAt ? ` · dernière copie à ${new Date(mirror.savedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}
        </p>
      )}
      <div className="mt-3.5 flex flex-wrap gap-2">
        <button onClick={exportBackup} className="btn-primary text-[13px]">Sauvegarder maintenant</button>
        <button onClick={() => fileRef.current?.click()} className={btn}>Restaurer une sauvegarde</button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Fichier de sauvegarde" onChange={(e) => setPending(e.target.files?.[0] ?? null)} />
      </div>
      <label className="mt-3.5 flex flex-wrap items-center gap-2 text-[13px] text-ink">Me le rappeler
        <select value={every} onChange={(e) => { const v = Number(e.target.value); setEvery(v); localStorage.setItem(REMIND_DAYS_KEY, String(v)); window.dispatchEvent(new Event(BACKUP_EVENT)); }} className="input-base py-1 text-[13px]">
          {[7, 14, 30, 60, 90].map((d) => <option key={d} value={d}>tous les {d} jours</option>)}
          <option value={0}>jamais</option>
        </select>
      </label>
      {msg && <p className={`mt-3 text-[13px] ${msg.ok ? 'text-gain' : 'text-accent-red'}`}>{msg.text}</p>}
      <Modal open={!!pending} onClose={() => setPending(null)} title="Restaurer cette sauvegarde ?" maxWidth="max-w-md">
        <p className="text-sm text-ink">« {pending?.name} » va remplacer toutes les données actuelles de ce navigateur.</p>
        <p className="mt-1.5 text-xs text-ink-muted">Si tu as fait des changements depuis, sauvegarde-les d’abord.</p>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={() => setPending(null)} className="btn-ghost">Annuler</button>
          <button onClick={restore} className="btn-primary">Restaurer</button>
        </div>
      </Modal>
    </section>
  );
}

// ── Courtiers et frais ─────────────────────────────────────────────────────
type BrokerForm = { id: string | null; name: string; upTo: string; fixedFee: string; pctAfter: string; minFee: string; etfFree: boolean; custodyFee: string; monthlyFee: string; inactivityFee: string };
const toForm = (p?: BrokerFeeProfile): BrokerForm => {
  const t = p ? [...p.tiers].sort((a, b) => a.upTo - b.upTo).at(-1) : undefined;
  return {
    id: p?.id ?? null, name: p?.name ?? '', upTo: n(t?.upTo), fixedFee: n(t?.fixedFee), pctAfter: n(t?.pctAfter), minFee: n(t?.minFee),
    etfFree: !!p?.etfTiers?.length && p.etfTiers.every((x) => x.fixedFee === 0 && x.pctAfter === 0),
    custodyFee: n(p?.custodyFee), monthlyFee: n(p?.monthlyFee), inactivityFee: n(p?.inactivityFee),
  };
};

export function BrokersCard({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const profiles = Object.values(state.brokerFeeProfiles);
  const [form, setForm] = useState<BrokerForm | null>(null);
  const [error, setError] = useState<string | null>(null);
  const usedBy = (id: string) => state.brokerEnvelopes.filter((e) => e.brokerId === id).map((e) => e.name);
  const build = (f: BrokerForm): BrokerFeeProfile => {
    const old = f.id ? state.brokerFeeProfiles[f.id] : undefined;
    const tier = { upTo: toNum(f.upTo), fixedFee: toNum(f.fixedFee), pctAfter: toNum(f.pctAfter), ...(toNum(f.minFee) ? { minFee: toNum(f.minFee) } : {}) };
    return {
      id: f.id ?? `custom_${uid()}`, name: f.name.trim(), tiers: [tier],
      etfTiers: f.etfFree ? [{ upTo: tier.upTo, fixedFee: 0, pctAfter: 0 }] : undefined,
      ttfRate: old?.ttfRate ?? 0.4, custodyFee: toNum(f.custodyFee), monthlyFee: toNum(f.monthlyFee), inactivityFee: toNum(f.inactivityFee), isPreset: old?.isPreset ?? false,
    };
  };
  const save = () => {
    if (!form) return;
    if (!form.name.trim()) { setError('Donne un nom au tarif (ex. « Fortuneo — Starter »).'); return; }
    if (!(toNum(form.upTo) > 0) && !(toNum(form.pctAfter) > 0) && !(toNum(form.fixedFee) > 0)) { setError('Indique au moins des frais fixes ou un pourcentage.'); return; }
    const p = build(form);
    set((s) => ({ ...s, brokerFeeProfiles: { ...s.brokerFeeProfiles, [p.id]: p } }));
    setForm(null);
  };
  const remove = (id: string) => set((s) => {
    const next = { ...s.brokerFeeProfiles };
    delete next[id];
    return { ...s, brokerFeeProfiles: next };
  });
  const preview = form ? build(form) : null;
  const fld = (k: keyof BrokerForm, label: string, ph = '') => form && (
    <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">{label}</span>
      <input inputMode="decimal" value={form[k] as string} onChange={(e) => setForm({ ...form, [k]: e.target.value })} placeholder={ph} className="input-base num w-full text-right" /></label>
  );
  return (
    <section className={card}>
      <h2 className="text-[15px] font-semibold text-ink">Courtiers et frais</h2>
      <p className="mt-0.5 text-[13px] text-ink-muted">Utilisés pour calculer les frais de chaque ordre. Sur un PEA, les frais d’un ordre passé en ligne sont plafonnés à 0,5 % : l’appli l’applique toute seule.</p>
      <div className="mt-3">
        {profiles.map((p) => {
          const used = usedBy(p.id);
          return (
            <div key={p.id} className="num grid grid-cols-[minmax(0,1fr)_auto_28px] items-center gap-2.5 border-t border-line py-2.5">
              <div className="min-w-0"><div className="truncate font-medium text-ink">{p.name}</div><div className="text-xs text-ink-muted">{feeSummary(p)}{p.etfTiers?.every((x) => !x.fixedFee && !x.pctAfter) ? ' · ETF maison sans frais' : ''}{p.inactivityFee ? ` · inactivité ${n(p.inactivityFee)} €/mois` : ''}</div></div>
              <span className="text-right text-xs text-ink-muted">{used.length ? used.join(', ') : 'non utilisé'}</span>
              <RowMenu label={`Plus d’actions pour ${p.name}`} items={[
                { label: 'Modifier', onClick: () => { setError(null); setForm(toForm(p)); } },
                { label: 'Dupliquer', onClick: () => { setError(null); setForm({ ...toForm(p), id: null, name: `${p.name} (copie)` }); } },
                ...(used.length ? [] : [{ label: 'Supprimer', danger: true, onClick: () => remove(p.id) }]),
              ]} />
            </div>
          );
        })}
      </div>
      <button onClick={() => { setError(null); setForm(toForm()); }} className="mt-2 text-[13px] font-semibold text-brand hover:underline">+ Ajouter un courtier</button>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Modifier le tarif' : 'Nouveau tarif de courtier'} maxWidth="max-w-lg">
        {form && preview && (
          <div className="flex flex-col gap-3.5">
            <label className="block"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Nom</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex. Fortuneo — Starter" className="input-base w-full" /></label>
            <div className="grid grid-cols-2 gap-3">
              {fld('fixedFee', 'Frais fixes par ordre (€)', '1,99')}
              {fld('upTo', 'Jusqu’à (€ d’ordre)', '500')}
              {fld('pctAfter', 'Au-delà, % du montant', '0,6')}
              {fld('minFee', 'Minimum au-delà (€)', 'aucun')}
            </div>
            <label className="flex items-center gap-2 text-[13px] text-ink"><input type="checkbox" checked={form.etfFree} onChange={(e) => setForm({ ...form, etfFree: e.target.checked })} className="h-4 w-4 accent-brand" />Les ETF maison du courtier sont sans frais à l’achat</label>
            <div className="grid grid-cols-3 gap-3">
              {fld('custodyFee', 'Droits de garde (€/an)', '0')}
              {fld('monthlyFee', 'Abonnement (€/mois)', '0')}
              {fld('inactivityFee', 'Inactivité (€/mois)', '0')}
            </div>
            <div className="num rounded-lg bg-bg-base px-3.5 py-2.5 text-[13px] text-ink-muted">
              Exemples : ordre de 300 € → <strong className="text-ink">{eur(brokerFee(preview, 300))}</strong> · 1 000 € → <strong className="text-ink">{eur(brokerFee(preview, 1000))}</strong> · 5 000 € → <strong className="text-ink">{eur(brokerFee(preview, 5000))}</strong>
              <span className="block text-xs">Sur un PEA : au plus 0,5 % de l’ordre ({eur0(5)} pour 1 000 €).</span>
            </div>
            <p className="text-xs text-ink-muted">Recopie la grille de ta brochure tarifaire : en dessous du seuil, des frais fixes ; au-dessus, un pourcentage du montant de l’ordre.</p>
            {error && <p className="text-sm text-accent-red">{error}</p>}
            <div className="flex justify-end gap-2"><button onClick={() => setForm(null)} className="btn-ghost">Annuler</button><button onClick={save} className="btn-primary">Enregistrer</button></div>
          </div>
        )}
      </Modal>
    </section>
  );
}

// ── Données ────────────────────────────────────────────────────────────────
export function DataCard({ state, set, year }: { state: AppState; set: (fn: (p: AppState) => AppState) => void; year: number }) {
  const [goal, setGoal] = useState(n(state.savingsGoal));
  const [confirmClear, setConfirmClear] = useState(false);
  const [typed, setTyped] = useState('');
  return (
    <section className={card}>
      <h2 className="text-[15px] font-semibold text-ink">Données</h2>
      <label className="mt-3 block max-w-sm"><span className="mb-1.5 block text-[12.5px] text-ink-muted">Objectif d’épargne de l’année (si le budget ne prévoit rien)</span>
        <div className="relative">
          <input inputMode="decimal" value={goal} onChange={(e) => { setGoal(e.target.value); set((p) => ({ ...p, savingsGoal: toNum(e.target.value) })); }} placeholder="0" aria-label="Objectif d’épargne de l’année" className="input-base num w-full pr-12 text-right" />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted">€/an</span>
        </div>
        <span className="mt-1 block text-xs text-ink-muted">La vue d’ensemble prend d’abord l’épargne prévue au Budget ; ce montant sert seulement si le budget est vide.</span>
      </label>
      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={() => downloadOperationsCsv(state, year)} className={btn}>Exporter les opérations en tableur (.csv)</button>
        <button onClick={() => { setTyped(''); setConfirmClear(true); }} className="rounded-lg border border-accent-red/40 px-3.5 py-2 text-[13px] font-medium text-accent-red hover:bg-accent-red/10">Tout effacer…</button>
      </div>
      <Modal open={confirmClear} onClose={() => setConfirmClear(false)} title="Tout effacer ?" maxWidth="max-w-md">
        <p className="text-sm text-ink">Toutes les données de l’appli dans ce navigateur seront supprimées : comptes, budget, réglages. C’est définitif.</p>
        <p className="mt-1.5 text-xs text-ink-muted">Sauvegarde d’abord si tu veux pouvoir revenir en arrière. Pour confirmer, écris <strong>EFFACER</strong>.</p>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Confirmation" className="input-base mt-3 w-full" />
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={() => setConfirmClear(false)} className="btn-ghost">Annuler</button>
          <button disabled={typed.trim().toUpperCase() !== 'EFFACER'} onClick={() => { void clearAllLocalData().then(() => window.location.reload()); }} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90 disabled:opacity-40">Tout effacer</button>
        </div>
      </Modal>
    </section>
  );
}
