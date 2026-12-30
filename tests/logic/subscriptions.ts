import { addMonths, findSubscriptions, reviewSubscriptions } from '@/subscriptions';
import { computeTodos } from '@/todos';
import { defaultYearState } from '@/defaults';
let ok = 0, ko = 0; const t = (n: string, c: boolean) => { if (c) ok++; else { ko++; console.log('KO', n); } };
let id = 0;
const op = (date: string, label: string, amount: number, category = 'À classer', raw = label) => ({ id: String(id++), date, label, raw, amount: -amount, category, key: String(id) });
const ym = (from: string, n: number, step = 1) => Array.from({ length: n }, (_, i) => addMonths(from, i * step));
const each = (label: string, dates: string[], amount: number | ((i: number) => number), cat?: string, raw?: string) => dates.map((d, i) => op(d, label, typeof amount === 'number' ? amount : amount(i), cat, raw));
// Statements cover Dec 2024 → 28 Nov 2026 (shopping of varying amounts, several times a month).
const base = ym('2024-12-03', 24).flatMap((d, i) => [op(d, 'EPICERIE', 20 + i, 'Courses'), op(d.slice(0, 8) + '28', 'EPICERIE', 35 + 2 * i, 'Courses')]);
const one = (...o: ReturnType<typeof op>[][]) => findSubscriptions([...base, ...o.flat()]);
const today = new Date('2026-12-23T10:00:00');

t('fin de mois', addMonths('2026-01-31', 1) === '2026-02-28' && addMonths('2026-11-30', 3) === '2027-02-28');
t('courses jamais prises', one().length === 0);
const m = one(each('VIDEO', ym('2026-07-05', 5), 13.49));
t('mensuel', m.length === 1 && m[0].every === 1 && m[0].yearly === 161.88 && !m[0].stopped && !m[0].fresh);
t('mensuel, fin de mois', one(each('BOX', ['2026-07-31', '2026-08-31', '2026-09-30', '2026-10-31', '2026-11-28'], 30))[0]?.every === 1);
t('trimestriel', one(each('ASSUR', ym('2026-02-12', 4, 3), 45, 'Assurances'))[0]?.every === 3);
t('annuel', one(each('LIVRAISON', ['2025-01-12', '2026-01-12'], 69.9, 'Abonnements'))[0]?.every === 12);
t('annuel, boutique : pas assez sûr', one(each('CADEAUX', ['2025-01-12', '2026-01-12'], 69.9)).length === 0);
const st = one(each('SPORT', ym('2026-01-05', 8), 29.99));
t('arrêté', st.length === 1 && st[0].stopped);
t('supermarché une fois par mois', one(each('CARREFOUR', ym('2026-07-05', 5), (i) => 50 + i, 'Courses')).length === 0);
t('achats sans rythme', one(each('SHOP', ['2026-07-02', '2026-08-19', '2026-11-04'], 20)).length === 0);
const two = one(each('STORE', ym('2026-07-02', 5), 2.99, 'Abonnements'), each('STORE', ym('2026-07-15', 5), 9.99, 'Abonnements'));
t('deux abonnements chez le même', two.length === 2 && two.every((s) => s.every === 1 && !s.stopped) && new Set(two.map((s) => s.key)).size === 2);
t('hausse ancienne gardée', one(each('MUSIQUE', ym('2026-02-05', 10), (i) => (i < 5 ? 10 : 13)))[0]?.ops.length === 10);
t('gros saut après un prix stable', one(each('LOGICIEL', ym('2026-07-05', 5), (i) => (i < 4 ? 5 : 12)))[0]?.changed?.to === 12);
t('nouveau, un seul paiement', (() => { const [s] = one([op('2026-11-14', 'CLOUD', 2.99, 'Abonnements')]); return s?.fresh && s.every === null && s.yearly === 0; })());
t('nouveau prélèvement non classé', one([op('2026-11-14', 'INCONNU', 9, 'À classer', 'PRLV SEPA INCONNU')]).length === 1);
t('achat par carte unique : rien', one([op('2026-11-14', 'INCONNU', 9)]).length === 0);
t('impôt : rien', one([op('2026-11-14', 'DGFIP', 300, 'Impôts', 'PRLV SEPA DGFIP')]).length === 0);
t('un crédit n’est pas un abonnement', !one(['2026-08-05', '2026-09-05', '2026-10-05', '2026-11-05'].map((d) => op(d, 'PRET IMMO', 829.87, 'Crédits'))).length);
t('premier relevé : pas « nouveau »', findSubscriptions([op('2026-11-14', 'CLOUD', 2.99, 'Abonnements'), op('2026-11-20', 'X', 5)]).length === 0);
// A month without statement does not break a run nor look like a stop.
const noAug = [...base.filter((o) => !o.date.startsWith('2026-08')), ...each('VIDEO', ['2026-06-05', '2026-07-05', '2026-09-05', '2026-10-05', '2026-11-05'], 13.49)];
t('relevé manquant', findSubscriptions(noAug)[0]?.ops.length === 5);
const july = [...base.filter((o) => o.date < '2026-08'), ...each('VIDEO', ym('2026-03-20', 5), 13.49)];
t('relevés en retard : pas « arrêté »', findSubscriptions(july)[0]?.stopped === false);

const all = [...base, ...each('JEUX', ym('2026-06-08', 6), 4.99, 'Loisirs'), op('2026-11-14', 'CLOUD', 2.99, 'Abonnements'),
  ...each('VIDEO', ym('2026-06-05', 6), (i) => (i < 5 ? 13.49 : 15.99), 'Abonnements'), ...each('LIVRAISON', ['2025-01-12', '2026-01-12'], 69.9, 'Abonnements'),
  ...each('SPORT', ym('2026-01-05', 8), 29.99)];
const marks = { JEUX: { status: 'cancel' as const, on: '2026-10-20' } };
const r = reviewSubscriptions({ realOps: all, subscriptionMarks: marks }, today);
t('4 alertes dans l’ordre', r.alerts.map((a) => a.kind).join() === 'cancel,price,new,next');
t('dans 20 jours', r.alerts[3].days === 20);
t('total sans l’arrêté ni le « à confirmer »', Math.abs(r.yearly - (4.99 * 12 + 15.99 * 12 + 69.9)) < 0.01 && r.stopped.length === 1);
t('noté après le paiement : pas d’alerte', !reviewSubscriptions({ realOps: all, subscriptionMarks: { JEUX: { status: 'cancel', on: '2026-11-08' } } }, today).alerts.some((a) => a.kind === 'cancel'));
t('alerte vue', reviewSubscriptions({ realOps: all, subscriptionMarks: marks, subscriptionSeen: r.alerts.map((a) => a.id) }, today).alerts.map((a) => a.kind).join() === 'cancel');
const h = reviewSubscriptions({ realOps: all, subscriptionMarks: { VIDEO: { status: 'not', on: '2026-12-01' } } }, today);
t('pas un abonnement', h.hidden.length === 1 && !h.active.some((s) => s.key === 'VIDEO') && !h.alerts.some((a) => a.sub.key === 'VIDEO'));
t('facture variable : pas d’alerte de hausse', !reviewSubscriptions({ realOps: [...base, ...each('ELEC', ym('2026-06-05', 6), (i) => 60 + i * 3, 'Énergie')] }, today).alerts.length);
const todo = computeTodos({ ...defaultYearState(2026), realOps: all, subscriptionMarks: marks }, { ratesToReview: 0 }, today).find((x) => x.id === 'subscriptions');
t('rappel « À faire »', todo?.title === 'Abonnements : 4 points à regarder' && todo.go === 'budget');
t('aucun relevé : rien', !computeTodos(defaultYearState(2026), { ratesToReview: 0 }, today).some((x) => x.id === 'subscriptions'));
console.log(ok, 'OK', ko, 'KO');
if (ko) process.exitCode = 1;
