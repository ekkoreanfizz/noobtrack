import {
  LayoutDashboard,
  PiggyBank,
  TrendingUp,
  Building2,
  Home,
  Wallet,
  Calculator,
  Settings as SettingsIcon,
  Sun,
  Moon,
  LineChart,
  LogOut,
} from 'lucide-react';
import { useTheme } from '@/theme';
import { useAuth } from '@/auth';

export type TabId =
  | 'dashboard'
  | 'savings'
  | 'investments'
  | 'employeeSavings'
  | 'realestate'
  | 'budget'
  | 'tax'
  | 'settings';

interface SidebarProps {
  tab: TabId;
  setTab: (t: TabId) => void;
}

interface SidebarSection {
  title: string;
  links: { id: TabId; label: string; icon: typeof LayoutDashboard; wip?: boolean }[];
}

const SECTIONS: SidebarSection[] = [
  {
    title: 'GÉNÉRAL',
    links: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ],
  },
  {
    title: 'LIQUIDITÉS',
    links: [
      { id: 'savings', label: 'Épargne Disponible', icon: PiggyBank },
    ],
  },
  {
    title: 'INVESTISSEMENTS',
    links: [
      { id: 'investments', label: 'Investissements', icon: TrendingUp },
      { id: 'employeeSavings', label: 'Épargne Salariale', icon: Building2, wip: true },
    ],
  },
  {
    title: 'PATRIMOINE',
    links: [
      { id: 'realestate', label: 'Immobilier', icon: Home },
    ],
  },
  {
    title: 'BUDGET',
    links: [
      { id: 'budget', label: 'Budget & Dépenses', icon: Wallet },
    ],
  },
  {
    title: 'OUTILS',
    links: [
      { id: 'tax', label: 'Simulateur Fiscal', icon: Calculator },
    ],
  },
];

export default function Sidebar({ tab, setTab }: SidebarProps) {
  const { theme, toggle } = useTheme();
  const { user, signOut } = useAuth();

  const linkClass = (active: boolean) =>
    `flex items-center gap-3 w-full rounded-lg px-3 py-2.5 text-sm font-medium transition ${
      active
        ? 'bg-brand-glow text-brand border border-brand/30'
        : 'text-gray-400 hover:text-white hover:bg-gray-800/50 border border-transparent'
    }`;

  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col bg-gray-900 border-r border-gray-800 text-gray-300">
      {/* Logo */}
      <div className="flex items-center justify-center gap-3 px-5 py-5 border-b border-gray-800">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-glow border border-brand/30">
          <LineChart className="h-5 w-5 text-brand" />
        </div>
        <div>
          <h1 className="text-lg font-bold text-white tracking-tight leading-tight">Noobtrack</h1>
          <p className="text-[11px] text-gray-500 leading-tight">Suivi de Patrimoine</p>
        </div>
      </div>

      {/* User indicator */}
      {user && (
        <div className="px-3 py-3 border-b border-gray-800">
          <div className="flex items-center gap-2.5 rounded-lg border border-line bg-bg-hover px-3 py-2">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-brand-glow border border-brand/30">
              <span className="text-sm font-bold text-brand">
                {user.email?.[0]?.toUpperCase() ?? '?'}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink truncate">{user.email}</p>
              <p className="text-[11px] text-ink-faint">Compte personnel</p>
            </div>
          </div>
        </div>
      )}

      {/* Main menu */}
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {SECTIONS.map((section, sIdx) => (
          <div key={section.title} className={sIdx > 0 ? 'mt-6' : ''}>
            <p className="px-3 mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
              {section.title}
            </p>
            <div className="space-y-1">
              {section.links.map((link) => {
                const Icon = link.icon;
                return (
                  <button
                    key={link.id}
                    onClick={() => setTab(link.id)}
                    className={linkClass(tab === link.id)}
                  >
                    <Icon style={{ width: 18, height: 18 }} className={tab === link.id ? 'text-brand' : ''} />
                    {link.label}
                    {link.wip && (
                      <span className="ml-auto rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-400 border border-amber-500/20">
                        à finir
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom section: settings + theme + logout */}
      <div className="px-3 py-3 border-t border-gray-800 space-y-1">
        <button
          onClick={() => setTab('settings')}
          className={linkClass(tab === 'settings')}
        >
          <SettingsIcon style={{ width: 18, height: 18 }} className={tab === 'settings' ? 'text-brand' : ''} />
          Réglages
        </button>

        <button
          onClick={toggle}
          className="flex items-center gap-3 w-full rounded-lg px-3 py-2.5 text-sm font-medium text-gray-400 hover:text-white hover:bg-gray-800/50 transition border border-transparent"
        >
          {theme === 'dark' ? <Sun style={{ width: 18, height: 18 }} /> : <Moon style={{ width: 18, height: 18 }} />}
          {theme === 'dark' ? 'Thème Clair' : 'Thème Sombre'}
        </button>

        <button
          onClick={() => signOut()}
          className="flex items-center gap-3 w-full rounded-lg px-3 py-2.5 text-sm font-medium text-gray-400 hover:text-accent-red hover:bg-gray-800/50 transition border border-transparent"
        >
          <LogOut style={{ width: 18, height: 18 }} />
          Se déconnecter
        </button>

        <p className="px-3 pt-2 text-[11px] text-gray-600 text-center leading-relaxed">
          Données synchronisées · Sauvegarde automatique
        </p>
      </div>
    </aside>
  );
}
