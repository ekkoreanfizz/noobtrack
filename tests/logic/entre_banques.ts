// Virements entre les deux banques d'une même personne : ni dépense, ni revenu, sans question. Opérations inventées.
import { realMonth, sentToAsk } from '@/budgetReal';
import { defaultYearState } from '@/defaults';
import { ownTransfers, settleOwn } from '@/ownTransfers';
import { cleanLabel, proposeCategory } from '@/statementImport';
import type { AppState, RealOp } from '@/types';

let failed = false;
const ok = (name: string, cond: boolean) => { if (!cond) failed = true; console.log(cond ? 'OK' : 'KO', name); };
const B = 'Boursobank', C = 'Caisse d’Epargne';
const op = (bank: string, date: string, amount: number, raw: string, category?: string): RealOp => {
  const c = cleanLabel(raw);
  return { id: `${bank}${date}${amount}${raw}`, date, label: c.label, raw, amount, category: category ?? proposeCategory({ date, raw, ...c, amount }), key: '', bank };
};
const month = (realOps: RealOp[]) => { const s: AppState = { ...defaultYearState(2026), realOps }; return { real: realMonth(s, 2026, 10, new Date(2027, 0, 2))!, ask: sentToAsk(s, '2026-11') }; };
const out = op(C, '2026-11-10', -400, 'VIR INST M EXEMPLE'), into = op(B, '2026-11-11', 400, 'VIR INST M EXEMPLE'), shop = op(B, '2026-11-12', -30, 'CARTE 11/11/26 CARREFOUR CB*0001');

const both = month([out, into, shop]);
ok('deux relevés : ni dépense, ni revenu, aucune question', both.real.spent === 30 && both.real.income === 0 && both.real.transfers === 0 && !both.real.received && !both.ask);
ok('un seul relevé : hors dépenses, mais la question est posée', month([out, shop]).real.spent === 30 && month([out, shop]).ask?.amount === 400);
ok('même banque, 4 jours d’écart ou un centime de différence : pas reliés', [{ ...into, bank: C }, { ...into, date: '2026-11-14' }, { ...into, amount: 400.01 }].every((x) => ownTransfers([out, x]).size === 0));
ok('un seul départ pour deux arrivées : la plus proche', [...ownTransfers([out, { ...into, id: 'loin', date: '2026-11-13' }, into])].join() === [out.id, into.id].join());
ok('classé à la main : respecté', ownTransfers([{ ...out, category: 'Loyer' }, into]).size === 0);
const card = op(C, '2026-11-10', -50, 'CB BOURSORAMA FACT 091126', 'À classer'), top = op(B, '2026-11-10', 50, 'RECHARGE PAR CARTE', 'À classer');
ok('argent ajouté par carte depuis l’autre banque : mis avec les virements', settleOwn([card, top]).every((o) => o.category === 'Virement (exclu)') && month(settleOwn([card, top])).real.spent === 0);
ok('achat par carte et virement reçu du même montant : l’achat reste une dépense', settleOwn([op(C, '2026-11-10', -50, 'CB BOUTIQUE', 'À classer'), op(B, '2026-11-10', 50, 'VIR INST AMI')])[0].category === 'À classer');
ok('« VIREMENT » en toutes lettres : pas une dépense', op(B, '2026-11-10', -400, 'VIREMENT SEPA M EXEMPLE').category === 'Virement (exclu)');
if (failed) process.exit(1);
