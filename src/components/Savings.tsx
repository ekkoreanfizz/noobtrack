import GlideBox from '@/components/GlideBox';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { AppState, SavingsAccount, SavingsDeposit } from '@/types';
import { isoLocal, eur, eur0, uid } from '@/format';
import { Modal, RowMenu } from '@/components/ui';
import { SAVINGS_PRESETS } from '@/defaults';
import { appliedRates, livretRate } from '@/rates';
import { getMonthData, savedInMonth } from '@/budgetPlan';
import { QUICK_ACTION_EVENT, type TabId } from '@/components/Sidebar';
import { cardColor } from '@/components/savings/livretColors';
import SavingsHero from '@/components/savings/SavingsHero';
import ReserveCard from '@/components/savings/ReserveCard';
import { reserveOf } from '@/reserve';
import { deleteLivret, livretEmptied } from '@/closedAccounts';
import AccountDetail from '@/components/savings/AccountDetail';
import EditAccountModal, { type EditForm } from '@/components/savings/EditAccountModal';
import { DASH_FRAME } from '@/components/dashboard/DashCard';
import { ChevronDown, PiggyBank } from 'lucide-react';
import MoveModal, { type MoveForm } from '@/components/savings/MoveModal';
import { earningBalance } from '@/livretInterest';
import InterestCard from '@/components/savings/InterestCard';
import QuickMove from '@/components/savings/QuickMove';
import { isStateSet, LIVRET_JEUNE_CEILING, PEL_CEILING, pelRate } from '@/savingsRules';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateFr = (iso: string) => iso.split('-').reverse().join('/');
/** "1er août 2026" from 2026-08-01. */
const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d === 1 ? '1ᵉʳ' : d} ${MONTHS[m - 1]} ${y}`;
};
/** 1.7 → "1,7", 2.25 → "2,25" (no trailing zero). */
const pct = (v: number) => String(+v.toFixed(2)).replace('.', ',');
const toNum = (v: string) => Number(String(v).replace(/\s/g, '').replace(',', '.'));
const interestOf = (a: SavingsAccount) => (earningBalance(a, a.balance) * a.rate) / 100;
const REGULATED = ['livretA', 'ldds', 'lep', 'livretJeune'];


export default function Savings({ state, set, year, go }: { state: AppState; set: (fn: (p: AppState) => AppState) => void; year: number; go: (t: TabId) => void }) {
  const today = new Date();
  const todayIso = isoLocal(today);
  const accounts = state.savingsAccounts;
  const [move, setMove] = useState<MoveForm | null>(null);
  const [edit, setEdit] = useState<EditForm | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<SavingsAccount | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  const [detail, setDetail] = useState<string | null>(null), closeDetail = useCallback(() => setDetail(null), []);
  const [undo, setUndo] = useState<{ label: string; restore: () => void } | null>(null);
  const undoTimer = useRef<number>();
  useEffect(() => () => window.clearTimeout(undoTimer.current), []);
  // Shortcuts from the "+" sheet and the first steps guide.
  useEffect(() => {
    const on = (e: Event) => {
      const a = (e as CustomEvent).detail;
      if (a === 'addSavings' || (a === 'deposit' && !state.savingsAccounts.length)) openAdd();
      else if (a === 'deposit') setFocusKey((k) => k + 1);
      else return;
      e.preventDefault(); // handled: the app stops sending it
    };
    window.addEventListener(QUICK_ACTION_EVENT, on);
    return () => window.removeEventListener(QUICK_ACTION_EVENT, on);
  });

  const interest = accounts.reduce((s, a) => s + interestOf(a), 0);
  const rates = useMemo(() => appliedRates(), []);

  // Regulated accounts compared with the official rates.
  const official = accounts.filter((a) => a.presetKey && livretRate(rates, a.presetKey));
  const outdated = official.filter((a) => livretRate(rates, a.presetKey!)!.rate !== a.rate);
  const applyOfficial = () => set((p) => ({
    ...p,
    savingsAccounts: p.savingsAccounts.map((a) => {
      const l = a.presetKey ? livretRate(rates, a.presetKey) : undefined;
      return l ? { ...a, rate: l.rate, ceiling: l.ceiling } : a;
    }),
  }));
  const ratesLine = (() => {
    const byRate = new Map<number, string[]>();
    for (const a of official) byRate.set(livretRate(rates, a.presetKey!)!.rate, [...(byRate.get(livretRate(rates, a.presetKey!)!.rate) ?? []), a.name]);
    const parts = [...byRate].map(([r, names]) => `${names.join(' et ')} à ${pct(r)} %`);
    const since = (rates.livrets as unknown as { livretA?: { since?: string } }).livretA?.since;
    const next = (rates.livrets as unknown as { nextRevision?: string }).nextRevision;
    return `${parts.join(', ')}${since ? ` depuis le ${longDate(since)}` : ''}.${next ? ` Prochaine révision le ${longDate(next)}.` : ''}`;
  })();

  // Budget: what is planned for each account this month (budget lines linked to it).
  const month = year === today.getFullYear() ? today.getMonth() : 11;
  const budgetLines = getMonthData(state, month).budgetSavings ?? [];
  const planFor = (a: SavingsAccount) => {
    const lines = budgetLines.filter((l) => l.target === `savings:${a.id}`);
    if (!lines.length) return null;
    const planned = lines.reduce((s, l) => s + (l.amount || 0), 0);
    const got = savedInMonth(state, `savings:${a.id}`, year, month, today);
    const paid = got?.paid ?? 0;
    const left = Math.max(0, planned - paid);
    const note = left <= 0.005 ? `${MONTHS[month]} : versé` : paid > 0 ? `${MONTHS[month]} : ${eur(paid)} versés, ${eur(left)} à verser` : `${MONTHS[month]} : pas encore versé`;
    return { planned, note, warn: left > 0.005 && year === today.getFullYear() };
  };

  const reserve = reserveOf(state, month);
  /** Livret that takes the cursor when a payment is asked from elsewhere: the first one with room left. */
  const payTo = (accounts.find((a) => !(a.ceiling > 0) || a.balance < a.ceiling) ?? accounts[0])?.id;

  const withUndo = (label: string, fn: () => void) => {
    const { savingsAccounts, savingsDeposits } = state;
    fn();
    window.clearTimeout(undoTimer.current);
    setUndo({ label, restore: () => set((p) => ({ ...p, savingsAccounts, savingsDeposits })) });
    undoTimer.current = window.setTimeout(() => setUndo(null), 7000);
  };

  // ── Versement / retrait ──
  /** The window, for what is not done every day: interest received, or a move from before the app (already in the balance). */
  const openMove = (accountId: string, side: 'in' | 'interest') => setMove({ accountId, side, amount: '', date: side === 'in' ? '' : todayIso, inBalance: side === 'in' });
  const quickMove = (a: SavingsAccount) => (amount: number, date: string) => withUndo(`${eur(Math.abs(amount))} ${amount > 0 ? 'versés sur' : 'retirés de'} ${a.name}`, () => saveMove({ id: uid(), date, accountId: a.id, amount }, amount));
  const saveMove = (dep: SavingsDeposit, delta: number) => {
    set((p) => ({
      ...p,
      savingsAccounts: delta ? p.savingsAccounts.map((a) => (a.id === dep.accountId ? { ...a, balance: +(a.balance + delta).toFixed(2) } : a)) : p.savingsAccounts,
      savingsDeposits: [...(p.savingsDeposits ?? []), dep],
    }));
    setMove(null);
  };
  /** A move inside the balance doesn't change it when removed or changed; one that was added to it does. */
  const balanceShift = (accountId: string, delta: number) => (list: SavingsAccount[]) =>
    delta ? list.map((a) => (a.id === accountId ? { ...a, balance: +(a.balance + delta).toFixed(2) } : a)) : list;
  const setInBalance = (d: SavingsDeposit, inBalance: boolean) => withUndo(inBalance ? `${eur(Math.abs(d.amount))} retirés du solde (déjà compris)` : `${eur(Math.abs(d.amount))} ajoutés au solde`, () => set((p) => ({
    ...p,
    savingsAccounts: balanceShift(d.accountId, inBalance ? -d.amount : d.amount)(p.savingsAccounts),
    savingsDeposits: (p.savingsDeposits ?? []).map((x) => (x.id === d.id ? { ...x, inBalance: inBalance || undefined } : x)),
  })));
  const setInterest = (d: SavingsDeposit, interest: boolean) => set((p) => ({
    ...p, savingsDeposits: (p.savingsDeposits ?? []).map((x) => (x.id === d.id ? { ...x, interest: interest || undefined } : x)),
  }));
  const setOwned = (d: SavingsDeposit, owned: boolean) => set((p) => ({ ...p, savingsDeposits: (p.savingsDeposits ?? []).map((x) => (x.id === d.id ? { ...x, owned: owned || undefined } : x)) }));
  const delMove = (d: SavingsDeposit) => withUndo(`${d.amount >= 0 ? 'Versement' : 'Retrait'} de ${eur(Math.abs(d.amount))} supprimé`, () => set((p) => ({
    ...p,
    savingsAccounts: balanceShift(d.accountId, d.inBalance ? 0 : -d.amount)(p.savingsAccounts),
    savingsDeposits: (p.savingsDeposits ?? []).filter((x) => x.id !== d.id),
  })));

  // ── Ajouter / modifier un livret ──
  const freePresets = SAVINGS_PRESETS.filter((pr) => !accounts.some((a) => a.presetKey === pr.key));
  const openAdd = () => {
    setEditError(null);
    const pr = freePresets[0];
    setEdit(pr ? { id: null, presetKey: pr.key, name: pr.name, rate: String(pr.rate).replace('.', ','), ceiling: String(pr.ceiling), balance: '', openedOn: '' }
      : { id: null, presetKey: '', name: '', rate: '', ceiling: '', balance: '', openedOn: '' });
  };
  const pickPreset = (key: string) => {
    if (!edit) return;
    const pr = SAVINGS_PRESETS.find((x) => x.key === key);
    setEdit(pr ? { ...edit, presetKey: key, name: pr.name, rate: String(pr.rate).replace('.', ','), ceiling: String(pr.ceiling) } : { ...edit, presetKey: '', name: '', rate: '', ceiling: '' });
  };
  const openEdit = (a: SavingsAccount) => { setEditError(null); setEdit({ id: a.id, presetKey: a.presetKey ?? '', name: a.name, rate: String(a.rate).replace('.', ','), ceiling: a.ceiling ? String(a.ceiling) : '', balance: String(a.balance).replace('.', ','), openedOn: a.openedOn ?? '' }); };
  const submitEdit = () => {
    if (!edit) return;
    const official = isStateSet(edit.presetKey) ? livretRate(rates, edit.presetKey) : undefined;
    const isPel = edit.presetKey === 'pel';
    const isJeune = edit.presetKey === 'livretJeune';
    const minJeune = livretRate(rates, 'livretA')?.rate ?? 0;
    // State-set accounts and the PEL: nothing to type, the rules give rate and ceiling.
    const rate = official ? official.rate : isPel ? (pelRate(edit.openedOn) ?? NaN) : toNum(edit.rate);
    const ceiling = official ? official.ceiling : isPel ? PEL_CEILING : isJeune ? LIVRET_JEUNE_CEILING : edit.ceiling.trim() ? toNum(edit.ceiling) : 0;
    const balance = edit.balance.trim() ? toNum(edit.balance) : 0;
    if (!edit.name.trim()) { setEditError('Donne un nom au livret.'); return; }
    if (isPel && !edit.openedOn) { setEditError('Indique la date d’ouverture du PEL : elle fixe son taux.'); return; }
    if (isPel && Number.isNaN(rate)) { setEditError('Date d’ouverture trop ancienne (avant juillet 1985) : vérifie-la.'); return; }
    if (!(rate >= 0) || Number.isNaN(rate)) { setEditError('Le taux doit être un nombre (ex. 1,7).'); return; }
    if (isJeune && rate < minJeune) { setEditError(`Le taux d’un Livret Jeune ne peut pas être sous celui du Livret A (${pct(minJeune)} %).`); return; }
    if (Number.isNaN(ceiling) || Number.isNaN(balance) || balance < 0) { setEditError('Vérifie le plafond et le solde.'); return; }
    const extra = isPel ? { openedOn: edit.openedOn } : {};
    if (edit.id) {
      set((p) => ({ ...p, savingsAccounts: p.savingsAccounts.map((a) => (a.id === edit.id ? { ...a, name: edit.name.trim(), rate, ceiling, balance, ...extra } : a)) }));
    } else {
      const acc: SavingsAccount = { id: uid(), name: edit.name.trim(), rate, ceiling, balance, isPreset: !!edit.presetKey, ...(edit.presetKey ? { presetKey: edit.presetKey } : {}), ...extra };
      set((p) => ({ ...p, savingsAccounts: [...p.savingsAccounts, acc] }));
    }
    setEdit(null);
  };
  const editingOfficial = edit?.presetKey && isStateSet(edit.presetKey) ? livretRate(rates, edit.presetKey) : undefined;

  const card = DASH_FRAME, opened = accounts.findIndex((a) => a.id === detail);

  return (
    <div className="mx-auto flex max-w-page flex-col gap-6">
      {/* En-tête */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[22px] font-semibold text-ink">Épargne</h1>
      </div>

      {accounts.length > 0 && <SavingsHero accounts={accounts} deposits={state.savingsDeposits ?? []} interest={interest} year={year}
        ratesOk={official.length ? !outdated.length : null} ratesTip={`Taux réglementés : ${ratesLine}`} />}

      {official.length > 0 && outdated.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-warn-bg px-4 py-3 text-[13px] text-ink">
          <span>{outdated.map((a) => `${a.name} est à ${pct(a.rate)} % dans l’appli, le taux officiel est ${pct(livretRate(rates, a.presetKey!)!.rate)} %`).join(' · ')}.</span>
          <button onClick={applyOfficial} className="font-medium text-brand hover:underline">Mettre les taux officiels</button>
        </div>
      )}
      <InterestCard accounts={accounts} deposits={state.savingsDeposits ?? []} todayIso={todayIso} onSave={(a, dep) => withUndo(`${eur(dep.amount)} d’intérêts notés sur ${a.name}`, () => saveMove(dep, dep.inBalance ? 0 : dep.amount))} />
      {/* Livrets */}
      {accounts.length === 0 ? (
        <section className={`${card} px-6 py-10 text-center`}>
          <p className="text-ink">Aucun livret pour l’instant.</p>
          <p className="mt-1 text-sm text-ink-muted">Ajoute ton Livret A, LDDS, LEP… avec son solde actuel : les taux officiels sont préremplis.</p>
          <button onClick={openAdd} className="btn-primary mt-4">+ Ajouter un livret</button>
        </section>
      ) : (
        <>
        <div className="-mb-2 flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold text-ink">Tes livrets</h2>
          <button onClick={openAdd} className="btn-primary rounded-full py-1.5 text-[13px]">+ Ajouter un livret</button>
        </div>
        <GlideBox order={accounts.map((a) => a.id).join()} className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {accounts.map((a, i) => {
            const fill = a.ceiling > 0 ? Math.min(100, (a.balance / a.ceiling) * 100) : 0;
            const room = a.ceiling > 0 ? a.ceiling - a.balance : null;
            const plan = planFor(a);
            const regulated = a.presetKey && REGULATED.includes(a.presetKey);
            return (
              <section key={a.id} data-glide={a.id} style={{ order: i * 2 }} className={`${card} flex flex-col px-6 py-4 ${detail === a.id ? '!border-brand' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span aria-hidden="true" className="shrink-0" style={{ color: cardColor(i) }}><PiggyBank size={18} /></span>
                    <div>
                    <h2 className="text-[15px] font-semibold text-ink">{a.name}</h2>
                    <div className="num text-[13px] text-ink-muted">{pct(a.rate)} %{regulated ? ' net · réglementé' : a.presetKey === 'pel' ? ` brut${a.openedOn ? ` · ouvert le ${dateFr(a.openedOn)}` : ''}` : ''}{interestOf(a) >= 0.5 && <span title="Au taux d’aujourd’hui, sur le solde d’aujourd’hui"> · <span className="text-gain">≈ +{eur0(interestOf(a))} par an</span></span>}</div>
                    </div>
                  </div>
                  <RowMenu label={`Plus d’actions pour ${a.name}`} items={[
                    { label: 'Modifier (nom, taux, plafond, solde)', onClick: () => openEdit(a) },
                    { label: 'Noter les intérêts reçus', onClick: () => openMove(a.id, 'interest') },
                    { label: 'Supprimer le livret', danger: true, onClick: () => setToDelete(a) },
                  ]} />
                </div>
                <div className="font-display num mt-2 flex flex-wrap items-baseline justify-between gap-x-3 text-[26px] font-semibold text-ink"><span>{eur(a.balance)}</span><button onClick={() => setDetail(detail === a.id ? null : a.id)} aria-expanded={detail === a.id} className="inline-flex items-center gap-1 font-sans text-[13px] font-medium text-brand hover:underline">Mouvements<ChevronDown size={14} className={`transition-transform ${detail === a.id ? 'rotate-180' : ''}`} /></button></div>
                {a.ceiling > 0 ? (
                  <>
                    <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-line-soft"><div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${fill}%`, background: cardColor(i) }} /></div>
                    <div className="num mt-2 flex justify-between text-[12.5px] text-ink-muted">
                      <span>{room! > 0 ? `encore ${eur0(room!)} de place` : 'plafond atteint'}</span><span>plafond {eur0(a.ceiling)}</span>
                    </div>
                  </>
                ) : <div className="mt-2 text-[12.5px] text-ink-muted">Sans plafond</div>}
                {plan && <p className={`num mt-3 text-[13px] ${plan.warn ? 'text-accent-amber' : 'text-ink-muted'}`} title="D’après la ligne de ton Budget reliée à ce livret">{eur0(plan.planned)} prévus par mois · {plan.note}</p>}
                <div className="mt-auto pt-3"><QuickMove account={a} todayIso={todayIso} focusKey={a.id === payTo ? focusKey : 0} onMove={quickMove(a)} /></div>
              </section>
            );
          })}
          {/* Under the row of its card, on the whole width: the page stays in view. */}
          {opened >= 0 && <div key={`detail-${accounts[opened].id}`} style={{ '--o2': (opened | 1) * 2 + 1, '--o3': (opened - (opened % 3) + 2) * 2 + 1 } as CSSProperties} className="[order:var(--o2)] md:col-span-2 lg:col-span-3 lg:[order:var(--o3)]">
            <AccountDetail account={accounts[opened]} deposits={state.savingsDeposits ?? []} onClose={closeDetail} onPast={(id) => openMove(id, 'in')} actions={{ setInBalance, setInterest, setOwned, delMove }} />
          </div>}
          <div data-glide="reserve" style={{ order: accounts.length * 2 }} className={`grid ${accounts.length % 2 ? '' : 'md:col-span-2'} ${['lg:col-span-3', 'lg:col-span-2', 'lg:col-span-1'][accounts.length % 3]}`}><ReserveCard wide={accounts.length % 3 === 0} reserve={reserve} set={set} go={go} /></div>
        </GlideBox>
        </>
      )}

      {/* Versement / retrait */}
      {move && <MoveModal start={move} accounts={accounts} todayIso={todayIso} onClose={() => setMove(null)} onSave={saveMove} />}

      {/* Ajouter / modifier un livret */}
      <EditAccountModal edit={edit} setEdit={setEdit} error={editError} setError={setEditError} freePresets={freePresets} pickPreset={pickPreset} official={editingOfficial} rates={rates} todayIso={todayIso} onSubmit={submitEdit} />

      {/* Supprimer un livret */}
      <Modal open={!!toDelete} onClose={() => setToDelete(null)} title="Supprimer le livret" maxWidth="max-w-sm">
        {toDelete && (
          <div>
            <p className="text-sm text-ink">Supprimer « <strong>{toDelete.name}</strong> » ({eur(toDelete.balance)}){livretEmptied(toDelete) ? '' : ' et ses mouvements'} ?</p>
            {livretEmptied(toDelete) && <p className="mt-2 text-xs text-ink-muted">Il est vide : ses mouvements restent comptés dans ton épargne de l’année.</p>}
            <p className="mt-2 text-xs text-ink-muted">Les lignes du budget reliées à ce livret restent, sans compte.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setToDelete(null)} className="btn-ghost">Annuler</button>
              <button onClick={() => {
                const a = toDelete;
                setToDelete(null);
                withUndo(`${a.name} supprimé`, () => set((p) => deleteLivret(p, a.id)));
              }} className="btn-primary bg-accent-red border-accent-red hover:bg-accent-red/90">Supprimer</button>
            </div>
          </div>
        )}
      </Modal>

      {undo && (
        <div role="status" className="num fixed inset-x-4 bottom-24 z-50 flex items-center justify-between gap-4 rounded-lg bg-ink px-4 py-3 text-sm text-bg-base shadow-xl md:inset-x-auto md:bottom-7 md:left-1/2 md:-translate-x-1/2">
          {undo.label}
          <button onClick={() => { undo.restore(); setUndo(null); }} className="font-medium text-[#E9C9A8] hover:underline">Annuler</button>
        </div>
      )}
    </div>
  );
}
