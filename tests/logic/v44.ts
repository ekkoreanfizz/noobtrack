import { DIVIDEND_FIXES, fixDividends } from '../../server/dividendFixes';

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

console.log(`${ok} vérifications`);
if (ko) process.exit(1);
