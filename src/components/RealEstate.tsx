import LoanSchedule from '@/components/LoanSchedule';
import { useEffect, useRef, useState } from 'react';
import type { AppState, RealEstateAsset, RealEstateKind } from '@/types';
import { eur, eur0, fr, uid } from '@/format';
import { Modal, RowMenu } from '@/components/ui';
import { QUICK_ACTION_EVENT } from '@/components/Sidebar';
import { annuity, currentRemaining, hasLoan, loanEnd, loanStartOf, paymentOf } from '@/realEstate';

const KINDS: RealEstateKind[] = ['Résidence principale', 'Investissement locatif', 'Résidence secondaire', 'Terrain', 'Local commercial', 'Autre'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const monthYear = (ym?: string | null) => {
  if (!ym) return '';
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};
const dateFr = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
const toNum = (v: string) => (v.trim() === '' ? 0 : Math.max(0, Number(v.replace(/\s/g, '').replace(',', '.')) || 0));
const numStr = (v?: number) => (v ? String(v).replace('.', ',') : '');
const years = (months: number) => (months % 12 === 0 ? `${months / 12} ans` : `${fr(months / 12, 1)} ans`);

type Form = {
  name: string; kind: RealEstateKind; estimatedValue: string; purchasePrice: string; purchaseDate: string;
  monthlyRent: string; monthlyCharges: string; hasLoan: boolean;
  loanInitialCapital: string; loanRate: string; loanDurationYears: string; loanStart: string;
  loanMonthlyPayment: string; loanMonthlyInsurance: string;
  fix: boolean; fixValue: string; fixDate: string;
};
const emptyForm = (): Form => ({
  name: '', kind: 'Résidence principale', estimatedValue: '', purchasePrice: '', purchaseDate: '', monthlyRent: '', monthlyCharges: '', hasLoan: false,
  loanInitialCapital: '', loanRate: '', loanDurationYears: '', loanStart: '', loanMonthlyPayment: '', loanMonthlyInsurance: '', fix: false, fixValue: '', fixDate: '',
});
const toForm = (a: RealEstateAsset): Form => ({
  name: a.name, kind: a.kind, estimatedValue: numStr(a.estimatedValue), purchasePrice: numStr(a.purchasePrice), purchaseDate: a.purchaseDate ?? '',
  monthlyRent: numStr(a.monthlyRent), monthlyCharges: numStr(a.monthlyCharges), hasLoan: hasLoan(a),
  loanInitialCapital: numStr(a.loanInitialCapital), loanRate: numStr(a.loanRate), loanDurationYears: a.loanDurationMonths ? numStr(+(a.loanDurationMonths / 12).toFixed(2)) : '',
  loanStart: loanStartOf(a) ?? '', loanMonthlyPayment: numStr(a.loanMonthlyPayment), loanMonthlyInsurance: numStr(a.loanMonthlyInsurance),
  fix: !!a.creditCheckpoint, fixValue: numStr(a.creditCheckpoint?.value), fixDate: a.creditCheckpoint?.date ?? '',
});

export default function RealEstate({ state, set }: { state: AppState; set: (fn: (p: AppState) => AppState) => void }) {
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const firstOfMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-01`;
  const assets = state.realEstateAssets ?? [];
  const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<RealEstateAsset | null>(null);
  const [undo, setUndo] = useState<{ label: string; restore: () => void } | null>(null);
  const undoTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);
  useEffect(() => {
    const on = (e: Event) => { if ((e as CustomEvent).detail === 'addProperty') { e.preventDefault(); setError(null); setEditing({ id: null, form: emptyForm() }); } };
    window.addEventListener(QUICK_ACTION_EVENT, on);
    return () => window.removeEventListener(QUICK_ACTION_EVENT, on);
  }, []);

  const gross = assets.reduce((s, a) => s + a.estimatedValue, 0);
  const debt = assets.reduce((s, a) => s + currentRemaining(a, today), 0);

  // ── Formulaire ──
  const f = editing?.form;
  const setF = (patch: Partial<Form>) => editing && setEditing({ ...editing, form: { ...editing.form, ...patch } });
  const durationMonths = f ? Math.round(toNum(f.loanDurationYears) * 12) : 0;
  const suggestedPayment = f ? annuity(toNum(f.loanInitialCapital), toNum(f.loanRate), durationMonths) : 0;
  const preview: RealEstateAsset | null = f ? buildAsset('preview', f) : null;
  function buildAsset(id: string, fm: Form): RealEstateAsset {
    const months = Math.round(toNum(fm.loanDurationYears) * 12);
    const base: RealEstateAsset = {
      id, name: fm.name.trim(), kind: fm.kind, estimatedValue: toNum(fm.estimatedValue), purchasePrice: toNum(fm.purchasePrice),
      purchaseDate: fm.purchaseDate || null, monthlyRent: fm.kind === 'Investissement locatif' ? toNum(fm.monthlyRent) : 0, monthlyCharges: toNum(fm.monthlyCharges),
      loanInitialCapital: fm.hasLoan ? toNum(fm.loanInitialCapital) : 0, loanRate: fm.hasLoan ? toNum(fm.loanRate) : 0, loanDurationMonths: fm.hasLoan ? months : 0,
      loanMonthlyPayment: fm.hasLoan ? (toNum(fm.loanMonthlyPayment) || +annuity(toNum(fm.loanInitialCapital), toNum(fm.loanRate), months).toFixed(2)) : 0,
      loanMonthlyInsurance: fm.hasLoan ? toNum(fm.loanMonthlyInsurance) : 0, remainingCredit: 0,
      ...(fm.hasLoan ? { loanStart: (fm.loanStart || fm.purchaseDate).slice(0, 7) || undefined } : {}),
      ...(fm.hasLoan && fm.fix && fm.fixValue.trim() ? { creditCheckpoint: { date: fm.fixDate || firstOfMonth, value: toNum(fm.fixValue) } } : {}),
    };
    return { ...base, remainingCredit: currentRemaining(base, today) };
  }
  const openAdd = () => { setError(null); setEditing({ id: null, form: emptyForm() }); };
  const openEdit = (a: RealEstateAsset, fix = false) => {
    setError(null);
    const fm = toForm(a);
    setEditing({ id: a.id, form: fix ? { ...fm, hasLoan: true, fix: true, fixValue: fm.fixValue || numStr(+currentRemaining(a, today).toFixed(2)), fixDate: fm.fixDate || firstOfMonth } : fm });
  };
  const save = () => {
    if (!editing || !f) return;
    if (!f.name.trim()) { setError('Donne un nom au bien.'); return; }
    if (!(toNum(f.estimatedValue) > 0)) { setError('Indique la valeur estimée du bien.'); return; }
    if (f.hasLoan && !(toNum(f.loanInitialCapital) > 0 && durationMonths > 0) && !(f.fix && f.fixValue.trim())) {
      setError('Pour le crédit, indique au moins le montant emprunté et la durée (ou le capital restant dû d’après ton tableau).'); return;
    }
    if (f.hasLoan && !(f.loanStart || f.purchaseDate) && !(f.fix && f.fixValue.trim())) { setError('Indique le mois de début du crédit (ou la date d’achat).'); return; }
    const old = editing.id ? assets.find((a) => a.id === editing.id) : undefined;
    const a = buildAsset(editing.id ?? uid(), f);
    const valueChanged = !old || old.estimatedValue !== a.estimatedValue;
    const withDate = { ...a, valueDate: valueChanged ? todayIso : old?.valueDate };
    set((p) => ({ ...p, realEstateAssets: editing.id ? p.realEstateAssets.map((x) => (x.id === editing.id ? withDate : x)) : [...p.realEstateAssets, withDate] }));
    setEditing(null);
  };
  const remove = (a: RealEstateAsset) => {
    const before = state.realEstateAssets;
    set((p) => ({ ...p, realEstateAssets: p.realEstateAssets.filter((x) => x.id !== a.id) }));
    window.clearTimeout(undoTimer.current);
    setUndo({ label: `${a.name} supprimé`, restore: () => set((p) => ({ ...p, realEstateAssets: before })) });
    undoTimer.current = window.setTimeout(() => setUndo(null), 7000);
  };

  const card = 'rounded-xl border border-line bg-bg-card';
  const lbl = 'mb-1.5 block text-[12.5px] text-ink-muted';
  const field = (k: keyof Form, label: string, ph = '', hint?: string) => f && (
    <label className="block"><span className={lbl}>{label}</span>
      <input inputMode="decimal" value={f[k] as string} onChange={(e) => setF({ [k]: e.target.value } as Partial<Form>)} placeholder={ph} className="input-base num w-full text-right" />
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );

  return (
    <div className="mx-auto flex max-w-[1160px] flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-[13px] text-ink-muted">Immobilier · {assets.length} bien{assets.length > 1 ? 's' : ''}</div>
          <h1 className="font-display num mt-1 text-[34px] sm:text-[40px] font-semibold leading-tight text-ink">{eur0(gross - debt)}</h1>
          {assets.length > 0 && <div className="num mt-0.5 text-sm text-ink-muted">{debt > 0 ? `net du crédit · ${eur0(gross)} de valeur estimée − ${eur0(debt)} restant dus` : `${eur0(gross)} de valeur estimée, sans crédit en cours`}</div>}
        </div>
        <button onClick={openAdd} className="btn-primary">+ Ajouter un bien</button>
      </div>

      {assets.length === 0 && (
        <section className={`${card} px-6 py-10 text-center`}>
          <p className="text-ink">Aucun bien pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">Ajoute ta résidence principale ou un bien locatif : avec les infos du crédit, le capital restant dû se calcule tout seul chaque mois.</p>
          <button onClick={openAdd} className="btn-primary mt-4">+ Ajouter un bien</button>
        </section>
      )}

      {assets.map((a) => {
        const rc = currentRemaining(a, today);
        const net = a.estimatedValue - rc;
        const loan = hasLoan(a);
        const pay = paymentOf(a);
        const rental = a.kind === 'Investissement locatif';
        const monthly = (loan ? pay + (a.loanMonthlyInsurance || 0) : 0) + (a.monthlyCharges || 0);
        const gain = a.purchasePrice > 0 ? a.estimatedValue - a.purchasePrice : null;
        const end = loanEnd(a);
        const start = loanStartOf(a);
        const repaid = a.loanInitialCapital > 0 ? Math.max(0, Math.min(1, (a.loanInitialCapital - rc) / a.loanInitialCapital)) : null;
        const stats = [
          { label: 'Valeur estimée', value: eur0(a.estimatedValue), sub: a.valueDate ? `mise à jour le ${dateFr(a.valueDate)}` : 'à mettre à jour de temps en temps' },
          ...(loan ? [{ label: 'Capital restant dû', value: eur0(rc), sub: a.creditCheckpoint ? `d’après ton tableau au ${dateFr(a.creditCheckpoint.date)}, puis calculé` : `calculé au 1ᵉʳ ${monthYear(firstOfMonth.slice(0, 7))}` }] : []),
          ...(loan ? [{ label: 'Part nette', value: eur0(net), sub: a.estimatedValue > 0 ? `${fr((net / a.estimatedValue) * 100, 1)} % du bien` : '' }] : []),
          ...(gain !== null ? [{ label: 'Plus-value latente', value: `${gain >= 0 ? '+' : '−'}${eur0(Math.abs(gain))}`, sub: 'vs prix d’achat, hors frais de notaire', tone: gain >= 0 ? 'text-gain' : 'text-accent-red' }] : []),
        ];
        return (
          <section key={a.id} className={`${card} px-5 py-5 sm:px-6`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-semibold text-ink">{a.name}</h2>
                  <span className="rounded-full bg-bg-hover px-2.5 py-0.5 text-xs font-semibold text-brand">{a.kind}</span>
                </div>
                {(a.purchaseDate || a.purchasePrice > 0) && (
                  <div className="num mt-0.5 text-[13px] text-ink-muted">{[a.purchaseDate && `Acheté en ${monthYear(a.purchaseDate.slice(0, 7))}`, a.purchasePrice > 0 && eur0(a.purchasePrice)].filter(Boolean).join(' · ')}</div>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => openEdit(a)} className="rounded-lg border border-line bg-bg-card px-3.5 py-1.5 text-[13px] font-medium text-ink hover:bg-bg-hover">Modifier</button>
                <RowMenu label={`Plus d’actions pour ${a.name}`} items={[
                  ...(loan ? [{ label: 'Corriger le capital restant dû', onClick: () => openEdit(a, true) }] : []),
                  { label: 'Supprimer le bien', danger: true, onClick: () => setToDelete(a) },
                ]} />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
              {stats.map((s) => (
                <div key={s.label} className="min-w-0 rounded-lg bg-bg-base px-3 py-2.5 sm:px-4 sm:py-3">
                  <div className="text-[12.5px] text-ink-muted">{s.label}</div>
                  <div className={`font-display num mt-0.5 text-[18px] sm:text-[22px] font-semibold ${'tone' in s && s.tone ? s.tone : 'text-ink'}`}>{s.value}</div>
                  <div className="num mt-0.5 text-[12.5px] text-ink-muted">{s.sub}</div>
                </div>
              ))}
            </div>

            {loan && repaid !== null && (
              <div className="mt-5">
                <div className="num flex flex-wrap justify-between gap-2 text-[13px]">
                  <span className="font-semibold text-ink">Crédit : {fr(repaid * 100, 1)} % remboursé</span>
                  <span className="text-ink-muted">{eur0(a.loanInitialCapital - rc)} sur {eur0(a.loanInitialCapital)}{end ? ` · dernière échéance vers ${monthYear(end)}` : ''}</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded bg-line-soft"><div className="h-2.5 rounded bg-bar" style={{ width: `${repaid * 100}%` }} /></div>
                <div className="num mt-1.5 flex justify-between gap-2 text-xs text-ink-muted">
                  <span>{monthYear(start)}</span>
                  <span>{eur0(a.loanInitialCapital)} · {String(+a.loanRate.toFixed(2)).replace('.', ',')} %{a.loanDurationMonths ? ` · ${years(a.loanDurationMonths)}` : ''}</span>
                  <span>{monthYear(end)}</span>
                </div>
              </div>
            )}

            {(monthly > 0 || rental) && (
              <div className="num mt-5 max-w-[460px] border-t border-line pt-4 text-[13.5px]">
                {rental && a.monthlyRent > 0 && <Line label="Loyer perçu" value={`+${eur(a.monthlyRent)}`} />}
                {loan && <Line label="Mensualité du crédit" value={eur(pay)} />}
                {loan && a.loanMonthlyInsurance > 0 && <Line label="Assurance emprunteur" value={eur(a.loanMonthlyInsurance)} />}
                {a.monthlyCharges > 0 && <Line label="Charges (copro, taxe foncière lissée…)" value={eur(a.monthlyCharges)} />}
                {rental
                  ? <Line strong label="Cash-flow mensuel" value={`${a.monthlyRent - monthly >= 0 ? '+' : '−'}${eur(Math.abs(a.monthlyRent - monthly))}`} tone={a.monthlyRent - monthly >= 0 ? 'text-gain' : 'text-accent-red'} />
                  : <Line strong label="Coût mensuel" value={eur(monthly)} />}
              </div>
            )}
            {loan && (
              <p className="mt-2.5 text-[12.5px] text-ink-muted">
                Le capital restant dû est recalculé chaque mois à partir du crédit (tu peux le corriger avec ton tableau d’amortissement). La mensualité et l’assurance sont reprises dans le Budget{rental && a.monthlyRent > 0 ? ', le loyer aussi' : ''}.
              </p>
            )}
            {!loan && rental && a.monthlyRent > 0 && <p className="mt-2.5 text-[12.5px] text-ink-muted">Le loyer est repris dans les revenus du Budget.</p>}
            {loan && <LoanSchedule asset={a} />}
          </section>
        );
      })}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Modifier le bien' : 'Ajouter un bien'} maxWidth="max-w-2xl">
        {f && preview && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2"><span className={lbl}>Nom</span>
                <input value={f.name} onChange={(e) => setF({ name: e.target.value })} placeholder="Ex. Appartement Lyon 3ᵉ" className="input-base w-full" /></label>
              <label className="block"><span className={lbl}>Type</span>
                <select value={f.kind} onChange={(e) => setF({ kind: e.target.value as RealEstateKind })} className="input-base w-full">{KINDS.map((k) => <option key={k}>{k}</option>)}</select></label>
              {field('estimatedValue', 'Valeur estimée aujourd’hui (€)', '', 'Prix auquel il se vendrait, à mettre à jour de temps en temps.')}
              {field('purchasePrice', 'Prix d’achat (€)', 'hors frais de notaire')}
              <label className="block"><span className={lbl}>Date d’achat</span>
                <input type="date" value={f.purchaseDate} max={todayIso} onChange={(e) => setF({ purchaseDate: e.target.value })} className="input-base w-full" /></label>
              {f.kind === 'Investissement locatif' && field('monthlyRent', 'Loyer mensuel perçu (€)', '', 'Repris dans les revenus du Budget.')}
              {field('monthlyCharges', 'Charges par mois (€)', '', 'Copro, taxe foncière divisée par 12, entretien…')}
            </div>

            <div className="border-t border-line pt-4">
              <label className="flex cursor-pointer items-center gap-2.5">
                <input type="checkbox" checked={f.hasLoan} onChange={(e) => setF({ hasLoan: e.target.checked })} className="h-4 w-4 accent-brand" />
                <span className="text-sm font-semibold text-ink">Acheté avec un crédit</span>
              </label>
              {f.hasLoan && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {field('loanInitialCapital', 'Montant emprunté (€)')}
                  {field('loanRate', 'Taux nominal (%)', 'ex. 1,5')}
                  {field('loanDurationYears', 'Durée (années)', 'ex. 25')}
                  <label className="block"><span className={lbl}>Début du crédit (mois)</span>
                    <input type="month" value={f.loanStart || f.purchaseDate.slice(0, 7)} onChange={(e) => setF({ loanStart: e.target.value })} className="input-base w-full" />
                    <span className="mt-1 block text-xs text-ink-muted">Par défaut, le mois d’achat.</span></label>
                  {field('loanMonthlyPayment', 'Mensualité hors assurance (€)', suggestedPayment > 0 ? fr(suggestedPayment, 2) : '', suggestedPayment > 0 && !f.loanMonthlyPayment ? `Calculée : ${eur(suggestedPayment)}. Mets celle de ton offre si elle diffère.` : undefined)}
                  {field('loanMonthlyInsurance', 'Assurance par mois (€)')}
                  <div className="rounded-lg bg-bg-base p-3.5 sm:col-span-2">
                    <div className="num flex items-baseline justify-between gap-3">
                      <span className="text-[13px] text-ink-muted">Capital restant dû au 1ᵉʳ {monthYear(firstOfMonth.slice(0, 7))}</span>
                      <span className="font-semibold text-ink">{eur(preview.remainingCredit)}</span>
                    </div>
                    <label className="mt-2 flex cursor-pointer items-center gap-2 text-[13px] text-ink">
                      <input type="checkbox" checked={f.fix} onChange={(e) => setF({ fix: e.target.checked, fixDate: f.fixDate || firstOfMonth, fixValue: f.fixValue || numStr(+preview.remainingCredit.toFixed(2)) })} className="h-4 w-4 accent-brand" />
                      Corriger avec mon tableau d’amortissement
                    </label>
                    {f.fix && (
                      <div className="mt-2.5 grid grid-cols-2 gap-3">
                        {field('fixValue', 'Capital restant dû (€)')}
                        <label className="block"><span className={lbl}>À la date du</span>
                          <input type="date" value={f.fixDate} onChange={(e) => setF({ fixDate: e.target.value })} className="input-base w-full" /></label>
                        <p className="col-span-2 text-xs text-ink-muted">Le calcul repart de ce montant, mois après mois, avec le taux et la mensualité.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            {error && <p className="text-sm text-accent-red">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <button onClick={() => setEditing(null)} className="btn-ghost">Annuler</button>
              <button onClick={save} className="btn-primary">{editing?.id ? 'Enregistrer' : 'Ajouter le bien'}</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Supprimer le bien" maxWidth="max-w-sm">
        {toDelete && (
          <div>
            <p className="text-sm text-ink">Supprimer « <strong>{toDelete.name}</strong> » ? Son crédit et son loyer disparaîtront aussi du Budget.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={() => { const a = toDelete; setToDelete(null); remove(a); }} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>

      {undo && (
        <div role="status" className="num fixed inset-x-4 bottom-24 z-50 flex items-center justify-between gap-4 rounded-lg bg-ink px-4 py-3 text-sm text-bg-base shadow-xl md:inset-x-auto md:bottom-7 md:left-1/2 md:-translate-x-1/2">
          {undo.label}
          <button onClick={() => { undo.restore(); setUndo(null); }} className="font-semibold text-[#E9C9A8] hover:underline">Annuler</button>
        </div>
      )}
    </div>
  );
}

function Line({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: string }) {
  return (
    <div className={`flex justify-between gap-3 py-1 ${strong ? 'font-semibold' : ''}`}>
      <span className={strong ? 'text-ink' : 'text-ink-muted'}>{label}</span><span className={tone ?? 'text-ink'}>{value}</span>
    </div>
  );
}
