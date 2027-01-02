import { curveOf, curveOrders, hasCurve } from '@/contractPerf';
import { freeEtfPurchase } from '@/fees';
import { linesOf } from '@/components/CustomCards';
import type { AppState, BrokerFeeProfile } from '@/types';

// A PER read from statements: a curve from the first one. Made-up figures.
let ok = 0, ko = 0;
const eq = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { ko++; console.log(`KO ${name} : ${JSON.stringify(a)} au lieu de ${JSON.stringify(b)}`); } };
const ISIN = 'LU0000000001';
const st = (date: string, paidIn: number, units: number, uv: number, fund: number) => ({ date, contract: 'X', paidIn, value: units * uv + fund, lines: [{ name: 'ETF', isin: ISIN, units, value: units * uv }, { name: 'FONDS PRIVE', units: 10, value: fund }], payments: [], balanced: true, sumLines: units * uv + fund });
const state = (...statements: ReturnType<typeof st>[]) => ({ brokerEnvelopes: [{ id: 'per', name: 'PER', kind: 'PER', cash: 0, statements }], brokerOrders: [] }) as unknown as AppState;
const closes = new Map([[ISIN, new Map([['2026-09-30', 10], ['2026-10-30', 11], ['2026-11-30', 12], ['2026-12-31', 12]])]]);
const run = (s: AppState, c = closes) => curveOf(curveOrders(s), c, s.brokerEnvelopes).perf.map((p) => +((p.index - 1) * 100).toFixed(2));

eq('un seul relevé : le fonds coté donne la courbe', run(state(st('2026-09-30', 1000, 90, 10, 100))), [0, 9, 18, 18]);
// 2nd statement: 120 € paid (10 units), the private fund won 20 €: 1180 + 120 + 20 = 1320.
eq('2e relevé : le versement n’est pas un gain, le fonds non coté est rattrapé', run(state(st('2026-09-30', 1000, 90, 10, 100), st('2026-12-31', 1120, 100, 12, 120)))[3] > 18, true);
eq('2e relevé sans rien de nouveau : rien ne bouge', run(state(st('2026-09-30', 1000, 90, 10, 100), st('2026-12-31', 1000, 90, 12, 100))), [0, 9, 18, 18]);
eq('cours d’une autre part (trop loin du relevé) : écarté', run(state(st('2026-09-30', 1000, 90, 50, 100))), []);
const priv = state({ ...st('2026-09-30', 1000, 90, 10, 100), lines: [{ name: 'FONDS PRIVE', units: 10, value: 100 }] as never });
eq('aucun fonds coté : pas de courbe', [hasCurve(priv, priv.brokerEnvelopes[0]), hasCurve(state(st('2026-09-30', 1, 1, 1, 1)), state(st('2026-09-30', 1, 1, 1, 1)).brokerEnvelopes[0])], [false, true]);

const p = { id: 'boursobank_decouverte', etfTiers: [{ fixedFee: 0, pctAfter: 0 }] } as unknown as BrokerFeeProfile;
const buy = (o: object) => freeEtfPurchase(p, { etf: true, name: 'Amundi MSCI World', date: '2026-11-02', amount: 500, ...o });
eq('ETF sans courtage : Amundi, dès 100 €, depuis le 5 octobre 2026', [buy({}), buy({ amount: 99 }), buy({ date: '2026-10-04' }), buy({ name: 'iShares Core' }), buy({ name: 'Amundi CAC 40 Daily (2x) Leveraged' }), buy({ etf: false })], [true, false, false, false, false, false]);
eq('petite carte seule : reste une moitié', [...linesOf([{ id: 'a', width: 'half', small: true }, { id: 'b', width: 'full' }]).values()], ['half', 'full']);
console.log(`\n${ok} OK, ${ko} KO`); if (ko) process.exit(1);
