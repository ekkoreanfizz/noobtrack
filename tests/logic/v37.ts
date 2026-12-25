/** 1.9.31 : points validés de l'audit. Données inventées. */
import { computeBilan } from '@/bilan';
import { defaultYearState } from '@/defaults';
import { monthTotals, lowerSavings } from '@/budgetYear';
import { likelyTarget } from '@/budgetPlan';
import { loanEnd, loanSchedule } from '@/realEstate';
import { badgeOf } from '@/watchBadge';
import { monthsText } from '@/reserve';
import { said } from '@/said';
import { FIRST } from '@/format';
import { sessionWord } from '@/brief';
import { demoYearState } from '@/defaults';
import { factsOf, type CompanyScore } from '@/scores';
import { importBackup } from '@/backup';
import { allValues } from '@/store';
import { longTiles } from '@/titleChart/tiles';
import type { AppState } from '@/types';

let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (typeof want === 'number' && typeof got === 'number' ? Math.abs(got - want) < 0.5 : got === want) ok++; else { ko++; console.log(`KO ${n} : ${String(got)} au lieu de ${String(want)}`); } };

// Bilan et Budget : mêmes revenus, même reste.
const today = new Date(2026, 11, 20, 12);
const base = defaultYearState(2026);
const asset = { id: 'loc', name: 'Studio', kind: 'Locatif', estimatedValue: 100000, purchasePrice: 90000, purchaseDate: '2020-01-01', monthlyRent: 700, monthlyCharges: 0, remainingCredit: 0 };
const s = { ...base, savingsAccounts: [{ id: 'la', name: 'Livret A', balance: 5000, rate: 1.7, ceiling: 22950 }], savingsDeposits: [{ id: 'd', accountId: 'la', date: '2026-03-05', amount: 5800 }],
  incomeSources: [{ id: 'i', name: 'Salaire', amount: 2000 }], budgetExpenses: [{ id: 'e', name: 'Courses', category: 'Courses', kind: 'courante', amount: 600 }], budgetSavings: [{ id: 'x', name: 'Livret A', amount: 500, target: 'savings:la' }],
  budgetMonths: {}, realOps: [], realEstateAssets: [asset] } as unknown as AppState;
const snaps = [{ date: '2026-12-01', total: 100 }, { date: '2026-12-20', total: 200 }].map((x) => ({ ...x, savings: x.total, investments: 0, realEstate: 0, employeeSavings: 0 })) as never;
const b = computeBilan(s, snaps, 2026, 11, today);
eq('Bilan : loyers comptés', b.income, 2700);
eq('Bilan : même reste libre que le Budget', b.left, monthTotals(s, 11).reste);
const y = computeBilan(s, snaps, 2026, null, today);
eq('versé depuis janvier, même si l’appli date de décembre', y.saved, 5800);
eq('le taux garde les mois suivis', y.savingRate, 0);
const withOps = { ...s, realOps: [{ id: '1', date: '2026-12-02', label: 'PAIE', amount: 2300, category: 'Revenu' }, { id: '2', date: '2026-12-03', label: 'SUPER', amount: -400, category: 'Courses' }] } as unknown as AppState;
eq('relevé : le vrai revenu compte', computeBilan(withOps, snaps, 2026, 11, today).income, 2300);
eq('relevé : reste = revenus − dépenses − versé', computeBilan(withOps, snaps, 2026, 11, today).left, 1900);

eq('épargne pas tenable', lowerSavings({ reste: -627, savings: 1000 })?.replace(/\s/g, ' '), 'Pour y arriver, prévois 627 € d’épargne en moins.');
eq('même sans épargne', /Même sans épargne/.test(lowerSavings({ reste: -900, savings: 200 }) ?? ''), true);
eq('budget tenu : rien', lowerSavings({ reste: 10, savings: 200 }), null);

const accounts = [{ id: 'a', label: 'Livret A' }, { id: 'l', label: 'LDDS' }, { id: 'p', label: 'PEA Bourso' }];
eq('ligne « Virement livret A »', likelyTarget('Virement livret A', accounts)?.id, 'a');
eq('ligne « Pea »', likelyTarget('Pea', accounts)?.id, 'p');
eq('« Vacances à la mer » ne vise aucun compte', likelyTarget('Vacances à la mer', accounts), null);

// Une seule fin de crédit : celle de l'échéancier, qui suit le capital corrigé.
const loan = { loanInitialCapital: 100000, loanRate: 2, loanDurationMonths: 240, loanMonthlyPayment: 505.88, loanStartDate: '2020-01-01', remainingCredit: 50000 } as unknown as Parameters<typeof loanEnd>[0];
eq('fin du crédit = dernière échéance', loanEnd(loan), loanSchedule(loan)?.at(-1)?.month);

eq('étiquette : résultats jeudi', badgeOf([], '2026-12-24', '2026-12-21'), 'Résultats jeudi');
eq('étiquette : un support proche ne suffit pas', badgeOf(['proche d’un support (12,00)'], undefined, '2026-12-21'), null);
eq('étiquette : croisement', badgeOf(['moyenne 50 j passée sous la 200 j'], '2027-02-01', '2026-12-21'), 'Tendance repassée à la baisse');

eq('4,99 mois = 5', monthsText(4.99), '5 mois'); eq('4,8 mois = 4', monthsText(4.8), '4 mois');
eq('« fetch failed » traduit', said(new TypeError('fetch failed')), 'pas de réponse, réessaie dans un moment');
eq('message français gardé', said(new Error('Erreur 404')), 'Erreur 404');
eq('1er juin', '1 juin 2026'.replace(...FIRST), '1er juin 2026'); eq('11 juin', '11 juin'.replace(...FIRST), '11 juin'); eq('lundi 1 juin', 'lundi 1 juin'.replace(...FIRST), 'lundi 1er juin');
const quote = (time: string) => new Map([['k', { pct: 1, time, symbol: null }]]);
eq('séance de la veille', sessionWord(quote('2026-12-24T12:00:00'), new Date('2026-12-25T10:00:00')), 'Hier');
eq('séance du jour', sessionWord(quote('2026-12-24T09:30:00'), new Date('2026-12-24T10:00:00')), 'Aujourd’hui');

const demo = demoYearState(2026);
eq('exemple : budget tenu', monthTotals(demo, 5).reste > 0, true);
eq('exemple : pas de loyer en plus du crédit', demo.budgetExpenses.some((e) => e.name === 'Loyer'), false);

const co = (name: string, good: string[], bad: string[] = []) => ({ name, good, bad, verdict: 'Même phrase. Suite' }) as unknown as CompanyScore;
const list = [co('A', ['Les ventes montent.', 'La dette est légère.']), co('B', ['Les ventes montent.'], ['La marge est mince.']), co('C', [])];
eq('fait le plus rare d’abord', factsOf(list)(list[0]), 'La dette est légère. Les ventes montent.');
eq('un point fort et un point faible', factsOf(list)(list[1]), 'Les ventes montent. La marge est mince.');
eq('rien de noté : le verdict', factsOf(list)(list[2]), 'Même phrase.');

// Zones : une bande dans le 1er soutien n'est pas un 2e soutien.
const zone = (lo: number, hi: number) => ({ zone: { lo, hi, id: `z${lo}`, src: 'c', pts: [], first: '2020-01-01' }, past: { ceilings: 0, floors: 1, crossed: null, sinceCross: 0 }, above: false, role: 'arrivee' });
const band = { role: 'tendance', line: { kind: 'support', from: { date: '2026-12-01', price: 67.6 }, perMonth: 0, thick: 1, touches: [], brokenAt: null, channel: null } };
const d = { last: ['2026-12-01', 80, 80, 80, 80, 0], rows: () => [], eu: ' €', video: null, band: null } as never;
const tiles = longTiles(d, { zones: [zone(63.5, 67.9), zone(37, 46)], lines: [band], lid: null } as never, false);
eq('2e soutien : la vraie zone suivante', tiles.find((t) => t.name === '2e soutien')?.band?.lo, 37);
eq('la bande dit où elle est', tiles.some((t) => /dans le 1er soutien/.test(t.name) && !t.band), true);

// Restaurer remplace tout.
const mem = new Map<string, string>();
Object.assign(globalThis, { localStorage: { get length() { return mem.size; }, key: (i: number) => [...mem.keys()][i] ?? null, getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } } });
mem.set('noobtrack-watchlist', '[1]'); mem.set('noobtrack-alerte-seuil', '8'); mem.set('autre-site', 'x');
const file = (o: object) => ({ text: async () => JSON.stringify(o) }) as unknown as File;
const run = async () => {
  await importBackup(file({ app: 'fin-tracker', version: 1, exportedAt: '', data: { 'fin-tracker-v2': { years: {}, currentYear: 2026 }, 'noobtrack-watchlist': [2] } })).catch((e: Error) => { ko++; console.log('KO restauration', e.message); });
  eq('réglage absent de la sauvegarde : retiré', allValues()['noobtrack-alerte-seuil'], undefined);
  eq('réglage de la sauvegarde : remis', allValues()['noobtrack-watchlist'], '[2]');
  eq('ce qui n’est pas à l’appli reste', mem.get('autre-site'), 'x');
  console.log(`1.9.31 audit : ${ok} OK, ${ko} KO`);
  if (ko) process.exit(1);
};
void run();
