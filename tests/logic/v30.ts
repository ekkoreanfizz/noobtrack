import { afterSplits, per } from '@/company';
import type { Candle } from '@/priceStats';
import { growthFor, growthOf, impliedGrowth, marksOf, positionOf, returnAt, startPlan, trendOf, twelveMonths, worthOf, yearlyDividend, type Mark, type ValuationData } from '@/valuation';
import { inZone, money, priceVerdict, reasons, secondReading } from '@/valuationWords';

// « Chère ou pas ? » : prix habituels, tendance, simulateur, PER après une division. Chiffres inventés.
let ok = 0, ko = 0;
const eq = (label: string, got: unknown, want: unknown) => { if (JSON.stringify(got) === JSON.stringify(want)) { ok++; console.log(`OK  ${label}`); } else { ko++; console.log(`KO  ${label}\n    attendu ${JSON.stringify(want)}\n    obtenu  ${JSON.stringify(got)}`); } };
const near = (label: string, got: number | null | undefined, want: number, tol = 0.01) => eq(label, got != null && Math.abs(got - want) <= tol ? 'bon' : got, 'bon');

const today = new Date('2026-12-24T12:00:00Z'), daily: Candle[] = [];
// A price that grows 7 % a year since 2003, then ends 20 % above.
for (let t = Date.parse('2003-01-02T12:00:00Z'), i = 0; t <= today.getTime(); t += 864e5) { const d = new Date(t), w = d.getUTCDay(); if (w === 0 || w === 6) continue; const c = 20 * 1.07 ** (i++ / 261); daily.push({ date: d.toISOString().slice(0, 10), open: c, close: c, high: c, low: c, volume: 1 }); }
const P = daily.at(-1)!.close, eps = (y: number) => 1 * 1.07 ** (y - 2014);
const data: ValuationData = { currency: 'EUR', accounts: 'EUR', years: Array.from({ length: 12 }, (_, i) => 2014 + i).map((y) => ({ end: `${y}-12-31`, eps: eps(y), fcf: eps(y) * 0.8, ocf: y > 2021 ? eps(y) * 1.5 : undefined, bv: 10 })), ttm: null, balance: [] };
const tr = trendOf(daily)!;
near('tendance : la droite retrouve 7 % par an', (Math.exp(tr.b) - 1) * 100, 7, 0.05); near('tendance : passe par le cours', tr.at(daily.at(-1)!.date), P, 0.1);
eq('tendance : rien sans un an de cours', trendOf(daily.slice(-100)), null);
near('12 mois : au milieu de l’année, moyenne des deux exercices', twelveMonths(data, 'eps')(Date.parse('2020-08-01')), (eps(2019) + eps(2020)) / 2, 1e-9);
eq('12 mois : un trou de deux ans reste un trou', twelveMonths({ years: [{ end: '2015-12-31', eps: 1 }, { end: '2019-12-31', eps: 2 }] }, 'eps')(Date.parse('2018-06-01')), undefined);
const divs = Array.from({ length: 12 }, (_, i) => ({ date: `${2015 + i}-05-${10 + (i % 5)}`, amount: 0.5 * 1.07 ** i }));
near('dividende : un seul versement par an, même décalé de quelques jours', yearlyDividend(divs, today).at('2025-05-11'), 0.5 * 1.07 ** 10, 1e-9);
const m = marksOf(data, daily, divs, [], today), get = (k: string) => m.find((x) => x.key === k)!;
eq('repères comptés : bénéfice, argent disponible, dividende, tendance', m.filter((x) => x.on).map((x) => x.key), ['per', 'fcf', 'div', 'trend']);
eq('repère sans 8 ans de chiffres : montré, pas compté', [get('ocf').on, /ans? de chiffres seulement/.test(get('ocf').why ?? '')], [false, true]);
eq('valeur comptable : réservée aux banques', [get('pb').on, marksOf({ ...data, industry: 'Banks—Regional' }, daily, divs, [], today).filter((x) => x.on).map((x) => x.key)], [false, ['per', 'pb', 'div', 'trend']]);
near('prix habituel = PER habituel × bénéfice', get('per').price, get('per').usual * eps(2025), 1e-6);
eq('concurrents : montrés, jamais comptés d’office', marksOf(data, daily, divs, [{ name: 'A', per: 20 }, { name: 'B', per: 30 }], today).filter((x) => x.key === 'peers').map((x) => [x.on, x.usual]), [[false, 25]]);
const at = (...p: number[]) => p.map((price, i) => ({ key: 'per', name: `R${i}`, price } as Mark));
eq('cours au-dessus de tous les repères', positionOf(107, at(80, 100)).why, '7\u00a0% au-dessus de son prix habituel, d’après 2 repères');
eq('mot pour chaque place', [positionOf(107, at(80, 100)), positionOf(60, at(80, 100)), positionOf(90, at(80, 100)), positionOf(102, at(80, 100)), positionOf(90, at(40, 100)), positionOf(90, at(80))].map((x) => x.state), ['high', 'low', 'usual', 'usual', 'split', 'none']);
eq('repère dans une zone du graphique', inZone(at(166, 126), 160, 170).map((x) => x.price), [166]);
const plan = { goal: 10, growth: 6, exit: 25, years: 5, payout: 50 }, w = worthOf(5, plan);
near('objectif : calcul à la main sur un an', worthOf(5, { goal: 10, growth: 0, exit: 20, years: 1, payout: 100 }), 105 / 1.1, 1e-9);
near('rendement à ce prix = l’objectif', returnAt(5, plan, w), 10, 1e-6); near('croissance qu’il faut à ce prix', growthFor(5, plan, w), 6, 1e-6);
near('croissance supposée : 2,5 % pour une rente à 10 %', impliedGrowth(1, 10, 1.025 / 0.075), 2.5, 1e-6);
eq('croissance supposée : rien sans argent disponible', impliedGrowth(-1, 10, 50), null);
near('croissance passée', growthOf(data, 'eps')?.pct, 7, 1e-6);
const fast: ValuationData = { years: [{ end: '2020-12-31', eps: 1 }, { end: '2025-12-31', eps: 10 }] };
eq('simulateur : départ prudent, croissance et revente plafonnées', startPlan(fast, 54, 60, 10, 2), { goal: 10, growth: 8, exit: 30, years: 5, payout: 20 });
eq('simulateur : jamais une revente plus chère qu’aujourd’hui, ni que d’habitude', [startPlan(fast, 26, 17, 10, 2).exit, startPlan(fast, 17, 26, 10, 2).exit], [17, 17]);
const y = [{ end: '2022-12-31', epsFrom: '2024-12-31', eps: 11 }, { end: '2025-12-31', epsFrom: '2025-12-31', eps: 11 }], s = [{ date: '2023-06-01', from: 1, to: 2 }, { date: '2026-06-10', from: 10, to: 11 }];
eq('PER après une division : bénéfice compté en actions d’aujourd’hui', afterSplits(y, s).map((x) => +x.eps!.toFixed(6)), [10, 10]); near('PER corrigé', per(200, afterSplits(y, s)[1]), 20, 1e-9);
eq('prix écrits', [money(166.4, 'EUR'), money(3.456, 'USD'), money(13860, 'GBp').replace(/\s/g, ' ')], ['166\u00a0€', '3,46\u00a0$', '13 860 pence']);
eq('raisons : bénéfice en hausse, moins que l’État', [reasons(data, P, divs, 90).good.some((x) => x.startsWith('Le bénéfice par action a augmenté de 7,0')), reasons(data, P, divs, 90).care.some((x) => x.includes('moins que l’État'))], [true, true]);
eq('case Prix : un fonds n’a pas de prix habituel', priceVerdict({ status: 'none', fund: true, data: {}, daily: [], divs: [], marks: [], position: null, ccy: 'EUR' }).word, 'Fonds (ETF)');
const lu = (close: number, zones: { lo: number; hi: number }[], ...prix: number[]) => { const marks = at(...prix).map((x) => ({ ...x, name: 'Tendance', on: true })); return secondReading({ status: 'ok', data: {}, daily: [{ ...daily[0], close }], divs: [], marks, position: positionOf(close, marks), ccy: 'EUR' }, zones)?.replace(/\u00a0/g, ' '); };
eq('double lecture : loin des zones', lu(120, [{ lo: 80, hi: 85 }], 90, 100), 'plutôt chère, 20 % au-dessus de son prix habituel');
eq('double lecture : au contact d’une zone avec un prix habituel', lu(86, [{ lo: 80, hi: 85 }], 84, 100), 'à son prix habituel, tout en bas de sa fourchette habituelle · au contact de la zone 80 € – 85 €, où tombe un prix habituel (tendance à 84 €)');
eq('double lecture : zone sans prix habituel', lu(82, [{ lo: 80, hi: 85 }], 100, 110)?.split(' · ')[1], 'dans la zone 80 € – 85 €, sans prix habituel dedans');
eq('double lecture : pas assez de repères', lu(82, [], 100), 'pas assez d’années de comptes pour situer le prix');
console.log(`Chère ou pas : ${ok} OK, ${ko} KO`);
if (ko) process.exit(1);
