import type { BrokerEnvelope, HoldingType } from '@/types';

/**
 * Life insurance (assurance vie) and PER contracts: no fee per order like a broker,
 * but a yearly % of the money held, plus a small % on ETF / share trades for some.
 * Figures read on the official pages on 9 December 2026:
 * - Linxea: linxea.com/assurance-vie/comparateur-de-contrat/ and linxea.com/spirit-2/
 * - PER BoursoBank (MATLA): boursobank.com/epargne/plan-epargne-retraite-individuel-perin-matla
 * - BoursoBank Vie (10 December 2026): boursobank.com aide en ligne « frais applicables », /epargne/assurance-vie/gestion-pilotee, /banque-privee/avantages-assurance-vie
 * Every figure stays editable on the account: contracts change their fees.
 */

export interface ContractFees {
  /** % taken on each payment. */
  entryPct: number;
  /** % per year on the units of account (UC: funds, ETF, shares). */
  mgmtUcPct: number;
  /** % per year on the euro fund (maximum announced). */
  mgmtEuroPct: number;
  /** Extra % per year of the managed mode (gestion pilotée), 0 in free mode. */
  pilotPct: number;
  /** % of the amount of each ETF / share trade. */
  tradePct: number;
}

export interface ContractMode {
  id: string;
  label: string;
  pilotPct: number;
  note?: string;
}

export interface ContractPreset {
  id: string;
  kind: 'Assurance Vie' | 'PER';
  name: string;
  insurer: string;
  fees: Omit<ContractFees, 'pilotPct'>;
  modes: ContractMode[];
  source: string;
  url: string;
  asOf: string;
  note?: string;
}

const LINXEA = { source: 'Comparatif des contrats Linxea', url: 'https://www.linxea.com/assurance-vie/comparateur-de-contrat/', asOf: '2026-12-09' };
const FREE: ContractMode = { id: 'libre', label: 'Gestion libre', pilotPct: 0 };

export const CONTRACT_PRESETS: ContractPreset[] = [
  {
    id: 'linxea-spirit-2', kind: 'Assurance Vie', name: 'Linxea Spirit 2', insurer: 'Spirica',
    fees: { entryPct: 0, mgmtUcPct: 0.5, mgmtEuroPct: 2, tradePct: 0.06 },
    modes: [FREE, { id: 'otea', label: 'Gestion pilotée OTEA Capital', pilotPct: 0.2 }, { id: 'yomoni', label: 'Gestion pilotée Yomoni', pilotPct: 0.7 }],
    ...LINXEA, source: 'Page Linxea Spirit 2', url: 'https://www.linxea.com/spirit-2/',
    note: 'Fonds en euros : 2 % par an au maximum annoncé. Actions : dès 0,06 %, plus taxes locales selon la place.',
  },
  {
    id: 'linxea-avenir-2', kind: 'Assurance Vie', name: 'Linxea Avenir 2+', insurer: 'Suravenir',
    fees: { entryPct: 0, mgmtUcPct: 0.6, mgmtEuroPct: 3, tradePct: 0.1 },
    modes: [FREE, { id: 'otea', label: 'Gestion pilotée OTEA Capital', pilotPct: 0.2 }, { id: 'amundi', label: 'Gestion pilotée Amundi', pilotPct: 0.39 }],
    ...LINXEA, note: 'Fonds en euros : 3 % par an au maximum annoncé.',
  },
  {
    id: 'linxea-vie', kind: 'Assurance Vie', name: 'Linxea Vie', insurer: 'Generali',
    fees: { entryPct: 0, mgmtUcPct: 0.6, mgmtEuroPct: 0.75, tradePct: 0 },
    modes: [FREE, { id: 'pilotee', label: 'Gestion pilotée (OTEA, Carmignac, Amundi)', pilotPct: 0.2 }],
    ...LINXEA,
  },
  {
    id: 'linxea-zen', kind: 'Assurance Vie', name: 'Linxea Zen', insurer: 'Apicil',
    fees: { entryPct: 0, mgmtUcPct: 0.6, mgmtEuroPct: 0.6, tradePct: 0.15 },
    modes: [FREE, { id: 'otea', label: 'Gestion pilotée OTEA Capital', pilotPct: 0.2 }],
    ...LINXEA,
  },
  {
    id: 'boursobank-vie', kind: 'Assurance Vie', name: 'BoursoBank Vie', insurer: 'Generali',
    fees: { entryPct: 0, mgmtUcPct: 0.75, mgmtEuroPct: 0.75, tradePct: 0 },
    modes: [FREE, { id: 'pilotee', label: 'Gestion pilotée (sans frais en plus)', pilotPct: 0 }],
    source: 'Aide en ligne BoursoBank (frais du contrat) et page Gestion pilotée', url: 'https://www.boursobank.com/epargne/assurance-vie/gestion-pilotee', asOf: '2026-12-10',
    note: 'Fonds en euros : 0,75 % par an au maximum. Avec BoursoFirst : 0,50 % sur les UC et 0,60 % sur le fonds en euros (à modifier ici). Frais sur les ETF non précisés par Bourso.',
  },
  {
    id: 'bourso-per-matla', kind: 'PER', name: 'PER BoursoBank (MATLA)', insurer: 'Oradea Vie',
    fees: { entryPct: 0, mgmtUcPct: 0.5, mgmtEuroPct: 0.5, tradePct: 0 },
    modes: [
      { id: 'prudent', label: 'Gestion pilotée Prudent', pilotPct: 0.35, note: 'Bourso annonce 0,89 % par an tout compris (ETF inclus).' },
      { id: 'equilibre', label: 'Gestion pilotée Équilibré', pilotPct: 0.35, note: 'Bourso annonce 0,96 % par an tout compris (ETF inclus).' },
      { id: 'dynamique', label: 'Gestion pilotée Dynamique', pilotPct: 0.35, note: 'Bourso annonce 1,00 % par an tout compris (ETF inclus).' },
      FREE,
    ],
    source: 'Page PER MATLA de BoursoBank', url: 'https://www.boursobank.com/epargne/plan-epargne-retraite-individuel-perin-matla', asOf: '2026-12-09',
    note: 'Frais d’allocation de la gestion pilotée : 0,35 % dans le détail des frais, 0,37 % au maximum dans la FAQ de Bourso.',
  },
];

export const OTHER_CONTRACT = 'autre';

export const contractPreset = (id?: string) => CONTRACT_PRESETS.find((p) => p.id === id);
export const presetsFor = (kind: BrokerEnvelope['kind']) => CONTRACT_PRESETS.filter((p) => p.kind === kind);
export const isContractKind = (kind: BrokerEnvelope['kind']) => kind === 'Assurance Vie' || kind === 'PER';

/** Fees of a preset in a mode, ready to store on the account. */
export function feesOf(presetId: string, modeId: string): ContractFees {
  const p = contractPreset(presetId);
  if (!p) return { entryPct: 0, mgmtUcPct: 0, mgmtEuroPct: 0, pilotPct: 0, tradePct: 0 };
  const m = p.modes.find((x) => x.id === modeId) ?? p.modes[0];
  return { ...p.fees, pilotPct: m.pilotPct };
}

/** Fee of one trade in a contract: a % on ETF / shares, nothing on funds and SCPI. */
export function contractTradeFee(env: BrokerEnvelope, amount: number, type?: HoldingType): number {
  const c = env.contract;
  if (!c || !(amount > 0)) return 0;
  if (type && type !== 'ETF' && type !== 'Action' && type !== 'Tracker') return 0;
  return +((amount * c.fees.tradePct) / 100).toFixed(2);
}

const n = (v: number) => String(+v.toFixed(2)).replace('.', ',');

/** "UC 0,5 %/an · fonds € 2 %/an · pilotée +0,2 %/an · ETF 0,06 %" */
export function contractSummary(f: ContractFees): string {
  return [
    f.entryPct ? `versements ${n(f.entryPct)} %` : '0 % sur versements',
    `UC ${n(f.mgmtUcPct)} %/an`,
    `fonds € ${n(f.mgmtEuroPct)} %/an`,
    f.pilotPct ? `pilotée +${n(f.pilotPct)} %/an` : '',
    `ETF/actions ${n(f.tradePct)} % par opération`,
  ].filter(Boolean).join(' · ');
}
