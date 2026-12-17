import { useEffect, useState } from 'react';
import { LayoutDashboard, PiggyBank, TrendingUp, Building2, Home, Wallet, Calculator, Settings as SettingsIcon, Plus, Menu, X, ArrowUpRight, Euro, Minus, RefreshCw, FileText, Gem, ScanSearch, Newspaper } from 'lucide-react';
import { BACKUP_EVENT, daysSinceBackup, exportBackup, remindDays } from '@/backup';

export type TabId =
  | 'dashboard'
  | 'savings'
  | 'investments'
  | 'analysis'
  | 'market'
  | 'employeeSavings'
  | 'realestate'
  | 'valuables'
  | 'budget'
  | 'tax'
  | 'bilan'
  | 'settings';

/** Quick actions of the "+" button (mobile) and of other shortcuts. */
/** Shortcuts that open a page and its form (from the "+" sheet or the first steps guide). */
export type QuickAction = 'order' | 'deposit' | 'expense' | 'refresh' | 'addSavings' | 'addAccount' | 'addProperty' | 'budget';
export const QUICK_ACTION_EVENT = 'noobtrack:quick-action';

const LINKS: { id: TabId; label: string; icon: typeof LayoutDashboard; group?: string }[] = [
  { id: 'dashboard', label: 'Vue d’ensemble', icon: LayoutDashboard, group: 'Patrimoine' },
  { id: 'savings', label: 'Épargne', icon: PiggyBank },
  { id: 'investments', label: 'Investissements', icon: TrendingUp },
  { id: 'employeeSavings', label: 'Épargne salariale', icon: Building2 },
  { id: 'realestate', label: 'Immobilier', icon: Home },
  { id: 'valuables', label: 'Objets de valeur', icon: Gem },
  { id: 'analysis', label: 'Analyse des titres', icon: ScanSearch, group: 'Investir' },
  { id: 'market', label: 'Actualité du marché', icon: Newspaper },
  { id: 'budget', label: 'Budget', icon: Wallet, group: 'Suivi' },
  { id: 'tax', label: 'Fiscalité', icon: Calculator },
  { id: 'bilan', label: 'Bilan', icon: FileText },
  { id: 'settings', label: 'Réglages', icon: SettingsIcon },
];

export type Hints = Partial<Record<TabId, string>>;

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="stroke-on-brand" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8" /></svg>
      </div>
      <span className="font-display text-lg font-semibold text-ink">Noobtrack</span>
    </div>
  );
}

function useBackupAge() {
  const [age, setAge] = useState(daysSinceBackup);
  useEffect(() => {
    const on = () => setAge(daysSinceBackup());
    window.addEventListener(BACKUP_EVENT, on);
    const t = setInterval(on, 3600_000);
    return () => { window.removeEventListener(BACKUP_EVENT, on); clearInterval(t); };
  }, []);
  return age;
}

/** Reminder in the menu when the last backup is old (every 30 days by default, set in Réglages). */
function BackupReminder({ compact = false }: { compact?: boolean }) {
  const { days, never } = useBackupAge();
  const every = remindDays();
  if (every === 0 || days < every) return null;
  const title = never ? `Aucune sauvegarde depuis ${days} jours` : `Dernière sauvegarde il y a ${days} jours`;
  if (compact) {
    return (
      <button onClick={exportBackup} className="rounded-full bg-warn-bg px-2.5 py-1 text-xs font-semibold text-accent-amber">
        Sauvegarde : {days} j
      </button>
    );
  }
  return (
    <div className="rounded-xl border border-accent-amber/30 bg-warn-bg px-3 py-3 text-[12.5px]">
      <div className="font-semibold text-accent-amber">{title}</div>
      <div className="text-ink-muted mt-0.5">Tes données ne vivent que dans ce navigateur.</div>
      <button onClick={exportBackup} className="mt-2 font-semibold text-brand hover:underline">Sauvegarder maintenant</button>
    </div>
  );
}

/** Desktop: menu on the left. */
export default function Sidebar({ tab, setTab, hints }: { tab: TabId; setTab: (t: TabId) => void; hints: Hints }) {
  return (
    <aside className="hidden md:flex h-screen w-60 shrink-0 flex-col bg-bg-panel border-r border-line px-4 py-7">
      <div className="px-2.5 pb-6"><Logo /></div>
      <nav aria-label="Navigation principale" className="flex flex-1 flex-col gap-0.5 overflow-y-auto">
        {LINKS.map((l) => {
          const link = (
            <button
              key={l.id}
              onClick={() => setTab(l.id)}
              aria-current={tab === l.id ? 'page' : undefined}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm transition ${tab === l.id ? 'bg-bg-hover font-semibold text-ink' : 'text-ink hover:bg-bg-hover/60'}`}
            >
              <span>{l.label}</span>
              {hints[l.id] && <span className="num text-xs text-ink-muted">{hints[l.id]}</span>}
            </button>
          );
          // Réglages sits at the bottom of the menu, apart from the pages.
          if (l.id === 'settings') return <div key={l.id} className="mt-auto pt-4">{link}</div>;
          if (!l.group) return link;
          return (
            // Each group opens with a thin line and a small, light title: it reads as a heading, not a link.
            <div key={l.id} className={l.id === 'dashboard' ? 'border-t border-line pt-3' : 'mt-4 border-t border-line pt-3'}>
              <div className="px-3 pb-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-muted/70">{l.group}</div>
              {link}
            </div>
          );
        })}
      </nav>
      <BackupReminder />
    </aside>
  );
}

/** Mobile: top bar and bottom tab bar with the "+" button. */
export function MobileNav({ tab, setTab, onAction }: { tab: TabId; setTab: (t: TabId) => void; onAction: (a: QuickAction) => void }) {
  const [sheet, setSheet] = useState<'none' | 'add' | 'more'>('none');
  const close = () => setSheet('none');
  const tabs: { id: TabId | 'add' | 'more'; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'dashboard', label: 'Accueil', icon: LayoutDashboard },
    { id: 'savings', label: 'Épargne', icon: PiggyBank },
    { id: 'add', label: '', icon: Plus },
    { id: 'investments', label: 'Placements', icon: TrendingUp },
    { id: 'more', label: 'Plus', icon: Menu },
  ];
  const more = LINKS.filter((l) => !['dashboard', 'savings', 'investments'].includes(l.id));
  const actions: { a: QuickAction; title: string; sub: string; icon: typeof Plus }[] = [
    { a: 'order', title: 'Un achat ou une vente', sub: 'PEA, CTO… le cours et les frais se remplissent seuls', icon: ArrowUpRight },
    { a: 'deposit', title: 'Un versement ou un retrait', sub: 'Livret A, LDDS, liquidités du PEA…', icon: Euro },
    { a: 'expense', title: 'Une dépense au budget', sub: 'Ajoutée au mois en cours', icon: Minus },
    { a: 'refresh', title: 'Actualiser les cours', sub: 'Met à jour le prix de tes lignes', icon: RefreshCw },
  ];
  return (
    <>
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between bg-bg-base/95 backdrop-blur px-4 pt-3 pb-2 border-b border-line-soft">
        <Logo />
        <BackupReminder compact />
      </header>

      <nav aria-label="Navigation principale" className="md:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-end border-t border-line bg-bg-card px-2 pt-2 pb-[max(env(safe-area-inset-bottom),12px)] text-[11px]">
        {tabs.map((t) => {
          const Icon = t.icon;
          if (t.id === 'add') {
            return (
              <button key="add" onClick={() => setSheet('add')} aria-label="Ajouter" className="flex justify-center">
                <span className="-mt-7 grid h-[52px] w-[52px] place-items-center rounded-full bg-brand text-on-brand shadow-lg"><Plus size={26} /></span>
              </button>
            );
          }
          const active = t.id === tab || (t.id === 'more' && more.some((m) => m.id === tab));
          return (
            <button key={t.id} onClick={() => (t.id === 'more' ? setSheet('more') : setTab(t.id as TabId))} className={`flex flex-col items-center gap-1 ${active ? 'text-ink font-semibold' : 'text-ink-muted'}`}>
              <span className={`grid h-7 w-9 place-items-center rounded-lg ${active ? 'bg-bg-hover' : ''}`}><Icon size={17} /></span>
              {t.label}
            </button>
          );
        })}
      </nav>

      {sheet !== 'none' && (
        <div className="md:hidden fixed inset-0 z-50" role="dialog" aria-modal="true">
          <button aria-label="Fermer" onClick={close} className="absolute inset-0 bg-ink/40" />
          <div className="absolute inset-x-0 bottom-0 rounded-t-2xl bg-bg-card px-5 pt-3 pb-8 shadow-2xl">
            <div className="mx-auto mb-3 h-1 w-10 rounded bg-line" />
            <div className="flex items-center justify-between mb-1">
              <span className="text-base font-semibold text-ink">{sheet === 'add' ? 'Ajouter' : 'Autres pages'}</span>
              <button onClick={close} aria-label="Fermer" className="p-1 text-ink-muted"><X size={18} /></button>
            </div>
            {sheet === 'add'
              ? actions.map(({ a, title, sub, icon: Icon }) => (
                <button key={a} onClick={() => { close(); onAction(a); }} className="flex w-full items-center gap-3.5 border-b border-line last:border-0 py-3 text-left">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-bg-hover text-brand"><Icon size={18} /></span>
                  <span><span className="block font-semibold text-ink">{title}</span><span className="text-[12.5px] text-ink-muted">{sub}</span></span>
                </button>
              ))
              : more.map((l) => {
                const Icon = l.icon;
                return (
                  <button key={l.id} onClick={() => { close(); setTab(l.id); }} className={`flex w-full items-center gap-3.5 border-b border-line last:border-0 py-3 text-left ${tab === l.id ? 'font-semibold' : ''}`}>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-bg-hover text-brand"><Icon size={18} /></span>
                    <span className="text-ink">{l.label}</span>
                  </button>
                );
              })}
          </div>
        </div>
      )}
    </>
  );
}
