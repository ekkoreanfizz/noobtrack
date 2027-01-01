import { fr } from '@/format';
import type { CompanyScore } from '@/scores';

/** What `/api/comparer` says of a company (see `server/compare.ts`). */
export interface Figures { end: string; per: number | null; growth: number | null; margin: number | null; debt: number | null; roe: number | null }
export interface PeerRow { ticker: string; name: string; own: boolean; score: number | null; figures: Figures | null }

export const nth = (n: number) => (n === 1 ? '1re' : `${n}e`);

/** The place of a company by its score among its peers; null without its own score or without another to compare with. */
export function rankOf(symbol: string, peers: string[], list: CompanyScore[]): { at: number; of: number } | null {
  const by = (s: string) => list.find((c) => c.symbol === s.toUpperCase())?.global ?? null, mine = by(symbol), all = peers.map(by).filter((v): v is number => v !== null);
  return mine === null || !all.length ? null : { at: 1 + all.filter((v) => v > mine).length, of: all.length + 1 };
}

const pct = (v: number, sign = false) => { const n = fr(Math.abs(v), 0); return `${n === '0' ? '' : v < 0 ? '−' : sign ? '+' : ''}${n}\u00a0%`; };
export interface Column { id: string; label: string; help: string; value: (r: PeerRow) => number | null; text: (v: number) => string; /** Which end is the best. */ best: 'high' | 'low' }

const COLUMNS: Record<'score' | 'per' | 'growth' | 'margin' | 'debt' | 'roe', Column> = {
  score: { id: 'score', label: 'Note sur 100', help: 'La note générale de l’appli. Moins de 8 points d’écart ne veut rien dire.', value: (r) => r.score, text: (v) => fr(v, 0), best: 'high' },
  per: { id: 'per', label: 'PER', help: 'Le prix de l’action divisé par le bénéfice des 12 derniers mois : le nombre d’années de bénéfice payées. Plus il est bas, moins l’action est chère. « perte » : elle perd de l’argent.', value: (r) => r.figures?.per ?? null, text: (v) => (v === 0 ? 'perte' : v > 100 ? 'plus de 100' : fr(v, 1)), best: 'low' },
  growth: { id: 'growth', label: 'Ventes sur un an', help: 'Les ventes de la dernière année publiée face à l’année d’avant. Un rachat ou une vente d’activité les change aussi.', value: (r) => r.figures?.growth ?? null, text: (v) => pct(v, true), best: 'high' },
  margin: { id: 'margin', label: 'Marge', help: 'La part des ventes qui reste en bénéfice.', value: (r) => r.figures?.margin ?? null, text: (v) => pct(v), best: 'high' },
  debt: { id: 'debt', label: 'Dette', help: 'Combien d’années de cash il faudrait pour rembourser ses dettes, loyers compris, une fois sa trésorerie retirée.', value: (r) => r.figures?.debt ?? null, text: (v) => (v < 0 ? 'pas de cash' : v === 0 ? 'aucune' : v < 0.05 ? 'presque rien' : `${fr(v, 1)}\u00a0an${v >= 2 ? 's' : ''} de cash`), best: 'low' },
  roe: { id: 'roe', label: 'Gain sur l’argent des actionnaires', help: 'Le bénéfice de l’année divisé par l’argent qui appartient aux actionnaires. Il remplace la marge et la dette, qui ne se lisent pas comme ailleurs chez une banque ou un assureur.', value: (r) => r.figures?.roe ?? null, text: (v) => pct(v), best: 'high' },
};
export const columnsOf = (bank: boolean): Column[] => (bank ? [COLUMNS.score, COLUMNS.per, COLUMNS.growth, COLUMNS.roe] : [COLUMNS.score, COLUMNS.per, COLUMNS.growth, COLUMNS.margin, COLUMNS.debt]);

/** The value to put in green; null when nothing stands out (all alike, or only one known). */
export function bestOf(c: Column, rows: PeerRow[]): string | null {
  const v = rows.map(c.value).filter((x): x is number => x !== null && !(c.id === 'per' && x <= 0) && !(c.id === 'debt' && x < 0));
  if (v.length < 2) return null;
  const best = c.text(c.best === 'high' ? Math.max(...v) : Math.min(...v));
  return v.every((x) => c.text(x) === best) ? null : best;
}

/** One sentence: its place by its score, then by its price. */
export function peersTitle(rows: PeerRow[]): string {
  const me = rows.find((r) => r.own);
  if (!me) return '';
  const scored = rows.filter((r) => r.score !== null), at = me.score === null ? 0 : 1 + scored.filter((r) => r.score! > me.score!).length;
  const first = me.score === null || scored.length < 2 ? '' : at === 1 ? (scored.filter((r) => r.score === me.score).length > 1 ? 'Parmi les mieux notées' : 'La mieux notée') : `${nth(at)} note`;
  const per = me.figures?.per ?? null, paid = rows.filter((r) => (r.figures?.per ?? 0) > 0), cheaper = per === null ? 0 : paid.filter((r) => r.figures!.per! < per).length;
  const price = per === null ? '' : per === 0 ? 'elle perd de l’argent' : paid.length < 2 ? '' : cheaper === 0 ? 'la moins chère selon le PER' : cheaper === paid.length - 1 ? 'la plus chère selon le PER' : `la ${nth(cheaper + 1)} moins chère selon le PER`;
  const said = [first && `${first} sur ${scored.length}`, price].filter(Boolean).join(', et ');
  return said ? said[0].toUpperCase() + said.slice(1) : 'Face à ses concurrents';
}
