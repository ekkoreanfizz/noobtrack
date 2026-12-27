import { useEffect, useState } from 'react';
import LogoMark from '@/components/LogoMark';
import ZoomControl from '@/components/ZoomControl';
import { LayoutDashboard, PiggyBank, TrendingUp, Building2, Home, Wallet, Calculator, Settings as SettingsIcon, Plus, Menu, X, ArrowUpRight, Euro, Minus, RefreshCw, FileText, Gem, ScanSearch, Newspaper, BookOpen, PieChart, Lock, Eye, EyeOff, Landmark, Hourglass } from 'lucide-react';
import { headNow, lock } from '@/vault/session';
import { useTheme } from '@/theme';
import { BACKUP_EVENT, daysSinceBackup, exportBackup, remindDays } from '@/backup';

export type TabId =
  | 'dashboard'
  | 'savings'
  | 'investments'
  | 'analysis'
  | 'market'
  | 'marketWeek'
  | 'agenda'
  | 'sectors'
  | 'resources'
  | 'employeeSavings'
  | 'realestate'
  | 'credits'
  | 'future'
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
  { id: 'credits', label: 'Crédits', icon: Landmark },
  { id: 'valuables', label: 'Objets de valeur', icon: Gem },
  { id: 'market', label: 'Marché', icon: Newspaper, group: 'Investir' },
  { id: 'sectors', label: 'Secteurs', icon: PieChart },
  { id: 'analysis', label: 'Mes titres', icon: ScanSearch },
  { id: 'resources', label: 'Ressources', icon: BookOpen },
  { id: 'budget', label: 'Budget', icon: Wallet, group: 'Suivi' },
  { id: 'tax', label: 'Fiscalité', icon: Calculator },
  { id: 'future', label: 'Avenir', icon: Hourglass },
  { id: 'bilan', label: 'Bilan', icon: FileText },
  { id: 'settings', label: 'Réglages', icon: SettingsIcon },
];

export type Hints = Partial<Record<TabId, string>>;

function Logo({ light = false }: { light?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className={`grid h-8 w-8 place-items-center rounded-lg ${light ? 'bg-white/15' : 'bg-brand'}`}>
        <LogoMark size={21} className={light ? 'text-white' : 'text-on-brand'} />
      </div>
      <span className={`font-display text-lg font-semibold ${light ? 'text-white' : 'text-ink'}`}>Noobitracker</span>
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
      <div className="text-ink-muted mt-0.5">Garde une copie ailleurs que sur ce PC.</div>
      <button onClick={exportBackup} className="mt-2 font-semibold text-brand hover:underline">Sauvegarder maintenant</button>
    </div>
  );
}

/** The pages in their groups (Patrimoine, Investir, Suivi): a group starts at the link that names it. */
function groups() {
  const out: { title: string; links: typeof LINKS }[] = [];
  for (const l of LINKS) {
    if (l.id === 'settings') continue;
    if (l.group || !out.length) out.push({ title: l.group ?? '', links: [] });
    out[out.length - 1].links.push(l);
  }
  return out;
}

/** The entry lit up: « Marché » for its three tabs. */
const entryOf = (t: TabId): TabId => (t === 'marketWeek' || t === 'agenda' ? 'market' : t);

/** The eye: hides every amount of the app in one click, from any page. */
function HideAmounts() {
  const { appearance: { discreet }, setAppearance } = useTheme();
  const Icon = discreet ? EyeOff : Eye;
  return (
    <button type="button" aria-pressed={discreet} aria-label="Cacher les montants" onClick={() => setAppearance({ discreet: !discreet })}
      title={discreet ? 'Montants cachés : clique pour les afficher' : 'Cacher les montants dans toute l’appli'}
      className={`-my-1 grid h-7 w-8 place-items-center rounded-[9px] transition ${discreet ? 'bg-[#fdfbf7] text-[rgb(var(--band-side))]' : 'text-white hover:bg-white/[0.16]'}`}><Icon size={16} /></button>
  );
}

/** Desktop: menu on the left, dark like the pages' bands, one frame per group with its title as a band. */
export default function Sidebar({ tab: shown, setTab, hints }: { tab: TabId; setTab: (t: TabId) => void; hints: Hints }) {
  const tab = entryOf(shown);
  const link = (l: (typeof LINKS)[number]) => (
    <button key={l.id} onClick={() => setTab(l.id)} aria-current={tab === l.id ? 'page' : undefined}
      className={`flex w-full items-center justify-between gap-2 rounded-[10px] px-3 py-[5px] text-[13.5px] transition ${tab === l.id ? 'bg-[#fdfbf7] font-semibold text-[rgb(var(--band-side))] shadow-[0_2px_0_#2a1c12]' : 'text-white hover:bg-white/10'}`}>
      <span>{l.label}</span>
      {hints[l.id] && <span className={`num whitespace-nowrap text-[11.5px] ${tab === l.id ? 'text-[#6b5e52]' : 'text-[#e9dccd]'}`}>{hints[l.id]}</span>}
    </button>
  );
  const settings = LINKS.find((l) => l.id === 'settings')!;
  return (
    <aside className="hidden md:flex h-[calc(100vh/var(--ui-zoom,1))] w-60 shrink-0 flex-col bg-[linear-gradient(180deg,rgb(var(--band-side))_0%,rgb(var(--band-1))_100%)] px-3 pb-4 pt-5">
      <div className="flex items-center justify-between pb-4 pl-2.5"><Logo light />
        {headNow() && <button type="button" onClick={() => void lock('demande')} title="Verrouiller" aria-label="Verrouiller l’appli" className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] text-white hover:bg-white/10"><Lock size={15} /></button>}</div>
      <nav aria-label="Navigation principale" className="flex flex-1 flex-col gap-2.5 overflow-y-auto">
        {groups().map((g, i) => (
          <section key={g.title} aria-label={g.title} className="shrink-0 overflow-hidden rounded-2xl border-[1.5px] border-white/[0.13] bg-white/[0.05] shadow-[0_2px_0_#2a1c12]">
            <div className="flex items-center justify-between border-b-[1.5px] border-white/[0.13] bg-white/[0.11] py-2 pl-[18px] pr-2.5">
              <h2 className="text-[13.5px] font-bold text-white">{g.title}</h2>
              {i === 0 && <HideAmounts />}
            </div>
            <div className="flex flex-col gap-0.5 p-1.5">{g.links.map(link)}</div>
          </section>
        ))}
      </nav>
      <BackupReminder />
      <div className="flex items-center gap-2 pt-2.5">{link(settings)}<ZoomControl /></div>
    </aside>
  );
}

/** Mobile: top bar and bottom tab bar with the "+" button. */
export function MobileNav({ tab: shown, setTab, onAction }: { tab: TabId; setTab: (t: TabId) => void; onAction: (a: QuickAction) => void }) {
  const [sheet, setSheet] = useState<'none' | 'add' | 'more'>('none');
  const tab = entryOf(shown);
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
