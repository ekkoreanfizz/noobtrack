import { DIVIDEND_FIXES, fixDividends, MISSING_DIVIDENDS } from '../../server/dividendFixes';
import { newDividends, nextDividend } from '../../src/dividendsAuto';
import type { AppState } from '../../src/types';

// Dividendes faux chez Yahoo, corrigés d'après les communiqués des entreprises (server/dividendFixes.ts).
let ok = 0, ko = 0;
const eq = (n: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { ko++; console.error(`✗ ${n}\n  obtenu  ${JSON.stringify(got)}\n  attendu ${JSON.stringify(want)}`); } };

const su = [{ date: '2017-05-08', amount: 2.04 }, { date: '2018-05-02', amount: 0.19 }, { date: '2019-04-30', amount: 2.35 }];
eq('Schneider 2018 : 2,20 €, le reste ne bouge pas', fixDividends('SU.PA', su, []).map((d) => d.amount), [2.04, 2.2, 2.35]);
eq('Yahoo corrigé : on ne touche plus à rien', fixDividends('SU.PA', [{ date: '2018-05-02', amount: 2.2 }], []), [{ date: '2018-05-02', amount: 2.2 }]);
eq('autre entreprise : rien', fixDividends('LR.PA', su, []), su);
eq('versement qui n’a pas eu lieu : retiré', fixDividends('HCA', [{ date: '2020-10-29', amount: 0.072 }, { date: '2021-03-16', amount: 0.48 }], []), [{ date: '2021-03-16', amount: 0.48 }]);
eq('action divisée par 2 plus tard', fixDividends('SU.PA', [{ date: '2018-05-02', amount: 0.095 }], [{ date: '2027-06-01', from: 1, to: 2 }]), [{ date: '2018-05-02', amount: 1.1 }]);
eq('division déjà comptée : rien de plus', fixDividends('5401.T', [{ date: '2025-09-29', amount: 60 }], [{ date: '2025-09-29', from: 1, to: 5 }]), [{ date: '2025-09-29', amount: 12 }]);
eq('chaque correction a sa source et change le montant', Object.values(DIVIDEND_FIXES).flat().every((f) => f.source.startsWith('https://') && f.wrong > 0 && Math.abs(f.right / f.wrong - 1) > 0.5), true);

// Versements oubliés par Yahoo.
const jci = [{ date: '2025-06-23', amount: 0.37 }, { date: '2026-03-16', amount: 0.4 }];
const full = fixDividends('JCI', jci, []);
eq('versements oubliés : ajoutés à leur place', full.map((d) => `${d.date} ${d.amount}`), ['2025-06-23 0.37', '2025-09-22 0.4', '2025-12-22 0.4', '2026-03-16 0.4']);
eq('le jour où Yahoo l’ajoute, même à une date un peu différente : une seule fois', fixDividends('JCI', [...jci, { date: '2025-09-19', amount: 0.4 }], []).filter((d) => d.date.startsWith('2025-09')).length, 1);
eq('versement avant la période demandée : pas ajouté', fixDividends('JCI', [], [], '2025-10-01').map((d) => d.date), ['2025-12-22']);
eq('versement oublié, action divisée par 2 plus tard', fixDividends('PUB.PA', [], [{ date: '2027-06-01', from: 1, to: 2 }]), [{ date: '2018-06-06', amount: 1 }]);
eq('chaque versement ajouté a une date, un montant et sa source', Object.values(MISSING_DIVIDENDS).flat().every((x) => /^20\d\d-\d\d-\d\d$/.test(x.date) && x.amount > 0 && x.source.startsWith('https://')), true);

// Un dividende déjà noté n’est ni proposé ni compté une deuxième fois.
const found = (dividends: unknown[], dividendsIgnored: string[] = [], res = full) => newDividends({
  brokerEnvelopes: [{ id: 'cto', name: 'CTO', kind: 'CTO', cash: 0, currency: 'USD' }],
  brokerOrders: [{ id: 'o', envelopeId: 'cto', ticker: 'JCI', name: 'Johnson Controls', side: 'buy', qty: 10, price: 60, date: '2025-07-01' }],
  dividends, dividendsIgnored,
} as unknown as AppState, { JCI: { currency: 'USD', dividends: res } }, new Date('2026-01-31T12:00:00Z')).map((d) => d.exDate);
const paid = (date: string, exDate?: string) => ({ id: date, date, envelopeId: 'cto', ticker: 'JCI', name: 'JCI', amount: 4, ...(exDate ? { exDate } : {}) });
eq('rien de noté : les deux versements sont proposés', found([]), ['2025-12-22', '2025-09-22']);
eq('noté à la main le jour du paiement (25 jours après) : pas proposé', found([paid('2025-10-17')]), ['2025-12-22']);
eq('les deux notés à la main : rien', found([paid('2025-10-17'), paid('2026-01-16')]), []);
eq('ajouté depuis l’appli, puis la date bouge chez Yahoo : pas proposé', found([paid('2025-09-22', '2025-09-22')], [], [{ date: '2025-09-19', amount: 0.4 }]), []);
eq('écarté, puis la date bouge chez Yahoo : pas proposé', found([], ['cto|JCI|2025-09-22'], [{ date: '2025-09-19', amount: 0.4 }]), []);
eq('deux versements à trois jours l’un de l’autre, un seul noté : l’autre est proposé', found([paid('2025-09-22', '2025-09-22')], [], [{ date: '2025-09-19', amount: 1 }, { date: '2025-09-22', amount: 0.4 }]), ['2025-09-19']);

eq('prochain dividende : le plus proche des 12 derniers mois, un an plus tard', nextDividend([{ date: '2026-06-10' }, { date: '2026-01-15' }, { date: '2025-06-10' }], '2026-12-28'), '2027-01-15');
eq('prochain dividende : plus rien depuis un an', nextDividend([{ date: '2025-06-10' }], '2026-12-28'), null);

console.log(`${ok} vérifications`);
if (ko) process.exit(1);
