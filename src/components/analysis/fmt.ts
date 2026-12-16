import { fr } from '@/format';

/** Small formatters shared by « Cours et risque » and its parts. */
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
export const dayLabel = (d: string, year = false) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}${year ? ` ${d.slice(0, 4)}` : ''}`;
export const pctS = (v: number | null | undefined, d = 1) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${fr(Math.abs(v), d)}\u00a0%`);
export const toneOf = (v: number | null | undefined) => (v === null || v === undefined ? 'text-ink' : v > 0 ? 'text-gain' : v < 0 ? 'text-accent-red' : 'text-ink');
export const RISK_CLS: Record<string, string> = { Calme: 'bg-gain/15 text-gain', Agitée: 'bg-warn-bg text-accent-amber', 'Très agitée': 'bg-accent-red/15 text-accent-red' };
