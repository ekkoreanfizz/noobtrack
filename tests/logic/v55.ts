import { fundName, fundNames } from '../../src/fundName';
let bad = 0;
const eq = (n: string, a: unknown, b: unknown) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) bad++; console.log(`${ok ? 'OK' : 'KO'} ${n}${ok ? '' : ` : ${JSON.stringify(a)}`}`); };
eq('fonds du relevé', fundName('PD-ISHARES MSCI JAPAN ESG ENHANCED CTB UCITS ETF'), 'MSCI Japan ESG Enhanced');
eq('maison citée deux fois', fundName('PD-ISHARES II PLC - ISHARES USD CORP BOND ESG SRI UCITS ETF'), 'USD Corp Bond ESG SRI');
eq('autres noms intacts', ['EssilorLuxottica', 'iShares MSCI World Swap PEA UCITS ETF', 'LVMH'].map(fundName), ['EssilorLuxottica', 'iShares MSCI World Swap PEA UCITS ETF', 'LVMH']);
const a = 'PD-ISHARES MSCI USA ETF', b = 'PD-ISHARES MSCI USA CTB UCITS ETF', m = fundNames([a, b, 'Danone']);
eq('deux fonds pareils : ce qui les sépare', [m.get(a), m.get(b), m.get('Danone')], ['MSCI USA', 'MSCI USA (CTB UCITS)', 'Danone']);
if (bad) process.exit(1);
