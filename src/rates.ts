import { said } from '@/said';
import { store } from '@/store';
import { useCallback, useEffect, useState } from 'react';
import EMBEDDED from '@/data/taux.json';
import type { AppState, TaxParams, BrokerEnvelopeKind } from '@/types';
import { TTF_LIST_KEY, TTF_YEAR } from '@/data/ttf2026';

/**
 * Official rates (tax brackets, social charges, PER caps, regulated savings…).
 * The app ships with a copy (src/data/taux.json); the up-to-date file lives in
 * the public GitHub repository ekkoreanfizz/noobtrack-taux, checked at start-up.
 * Nothing is applied without the user's click.
 */
export type Rates = typeof EMBEDDED;

const APPLIED_KEY = 'rates-applied-v1';
const REMOTE_KEY = 'rates-remote-v1';
const CHECK_EVERY_MS = 12 * 3600 * 1000;

export const embeddedRates: Rates = EMBEDDED;

function read<T>(key: string): T | null {
  try {
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, v: unknown) {
  try {
    store.setItem(key, JSON.stringify(v));
  } catch {
    /* storage full or unavailable: the check simply runs again next time */
  }
}

export const appliedRates = (): Rates => read<Rates>(APPLIED_KEY) ?? EMBEDDED;

/** PER caps for a year of payments, from the PASS of the previous year when the file has no explicit caps. */
export function perCaps(r: Rates, year: number): { min: number; max: number; estimated: boolean } {
  const caps = r.per.caps as Record<string, { min: number; max: number }>;
  if (caps[year]) return { ...caps[year], estimated: false };
  const pass = (r.per.pass as Record<string, number>)[year - 1];
  if (pass) return { min: Math.round(pass * 0.1), max: Math.round(pass * 0.8), estimated: false };
  const last = Object.keys(caps).map(Number).sort((a, b) => b - a)[0];
  return { ...caps[last], estimated: true };
}

/** Tax parameters for the simulator, built from the rates file. */
export function taxParamsFrom(r: Rates, year = new Date().getFullYear(), base?: TaxParams): TaxParams {
  const caps = perCaps(r, year);
  const ab = r.impot.abattementSalaires;
  const prev = base?.abattements;
  return {
    paramsYear: r.impot.year,
    brackets: r.impot.brackets.map((b, i) => ({ id: `b${i}`, rate: b.rate, limit: b.limit })),
    abattements: {
      salarie: { rate: ab.rate, min: ab.min, max: ab.max, hasMin: true, hasMax: true, label: prev?.salarie.label ?? 'Abattement forfaitaire frais professionnels (salarié)' },
      micro_bnc: { rate: r.impot.microBnc.rate, min: r.impot.microBnc.min, max: 0, hasMin: true, hasMax: false, label: prev?.micro_bnc.label ?? 'Abattement Micro-BNC (professions libérales)' },
      micro_bic: { rate: r.impot.microBic.rate, min: r.impot.microBic.min, max: 0, hasMin: true, hasMax: false, label: prev?.micro_bic.label ?? 'Abattement Micro-BIC (vente de marchandises)' },
      reel_controlee: prev?.reel_controlee ?? { rate: 0, min: 0, max: 0, hasMin: false, hasMax: false, label: "Régime réel / Déclaration contrôlée (pas d'abattement forfaitaire)" },
    },
    decoteForfaitSeul: r.impot.decote.seul,
    decoteForfaitCouple: r.impot.decote.couple,
    decoteTaux: r.impot.decote.taux,
    // A rates file applied before 1.9.5 has no such figures: the ones shipped with the app.
    qfHalfPart: (r.impot.quotientFamilial ?? EMBEDDED.impot.quotientFamilial).demiPart,
    qfSoloParent: (r.impot.quotientFamilial ?? EMBEDDED.impot.quotientFamilial).parentIsole,
    socialContrib: r.prelevementsSociaux.general,
    socialContribFoncier: r.prelevementsSociaux.assuranceVieFoncier,
    perCapRate: r.per.capRate,
    perCapMin: caps.min,
    perCapMax: caps.max,
    dons75Rate: r.dons.aidePersonnes.rate,
    dons75Cap: r.dons.aidePersonnes.cap,
    dons66Rate: r.dons.interetGeneral.rate,
    dons66CapRate: r.dons.interetGeneral.capRateOfIncome,
  };
}

/**
 * Brackets for this year's income: the latest known ones (those of the year after stay in use until the next budget), as long as the
 * user's figures are still the official ones of the year before (brackets corrected by hand are left alone).
 */
export function paramsForIncomeOf(p: TaxParams, incomeYear: number): { params: TaxParams; voted: boolean } {
  const v = EMBEDDED.impotVote;
  const official = EMBEDDED.impot.brackets;
  const sorted = [...p.brackets].sort((a, b) => a.limit - b.limit);
  const untouched = sorted.length === official.length && sorted.every((b, i) => b.limit === official[i].limit && b.rate === official[i].rate);
  if (incomeYear < v.year - 1 || (p.paramsYear ?? incomeYear) >= v.year || !untouched) return { params: p, voted: false };
  return {
    voted: true,
    params: {
      ...p, paramsYear: v.year,
      brackets: sorted.map((b, i) => ({ ...b, limit: v.limits[i] })),
      decoteForfaitSeul: v.decote.seul, decoteForfaitCouple: v.decote.couple,
      qfHalfPart: v.quotientFamilial.demiPart, qfSoloParent: v.quotientFamilial.parentIsole,
      abattements: { ...p.abattements, salarie: { ...p.abattements.salarie, ...v.abattementSalaires } },
    },
  };
}

/** Savings presets (Livret A…) with today's official rates. */
export const livretRate = (r: Rates, key: string): { rate: number; ceiling: number } | undefined =>
  (r.livrets as Record<string, unknown>)[key] as { rate: number; ceiling: number } | undefined;

/** Applies the rates to one year of data: simulator, regulated savings, social charges. */
export function applyRatesToState(s: AppState, r: Rates): AppState {
  const ps = r.prelevementsSociaux;
  return {
    ...s,
    taxParams: taxParamsFrom(r, new Date().getFullYear(), s.taxParams),
    savingsAccounts: s.savingsAccounts.map((a) => {
      const l = a.presetKey ? livretRate(r, a.presetKey) : undefined;
      return l ? { ...a, rate: l.rate, ceiling: l.ceiling } : a;
    }),
    brokerTaxConfig: Object.fromEntries(
      Object.entries(s.brokerTaxConfig).map(([k, v]) => [k, {
        ...v,
        socialContrib: (k as BrokerEnvelopeKind) === 'Assurance Vie' ? ps.assuranceVieFoncier : ps.general,
      }]),
    ) as AppState['brokerTaxConfig'],
  };
}

export interface RateChange { label: string; before: string; after: string }

const pctS = (v: number) => `${String(v).replace('.', ',')} %`;
const eurS = (v: number) => `${v.toLocaleString('fr-FR')} €`;

/** What changes between two versions of the file, in plain words. */
export function diffRates(a: Rates, b: Rates): RateChange[] {
  const out: RateChange[] = [];
  const add = (label: string, x: string, y: string) => { if (x !== y) out.push({ label, before: x, after: y }); };
  add('Barème de l’impôt', a.impot.brackets.map((t) => `${t.rate} % dès ${eurS(t.limit)}`).join(', '), b.impot.brackets.map((t) => `${t.rate} % dès ${eurS(t.limit)}`).join(', '));
  add('Décote', `${eurS(a.impot.decote.seul)} / ${eurS(a.impot.decote.couple)} − ${pctS(a.impot.decote.taux)}`, `${eurS(b.impot.decote.seul)} / ${eurS(b.impot.decote.couple)} − ${pctS(b.impot.decote.taux)}`);
  add('Abattement de 10 % (min – max)', `${eurS(a.impot.abattementSalaires.min)} – ${eurS(a.impot.abattementSalaires.max)}`, `${eurS(b.impot.abattementSalaires.min)} – ${eurS(b.impot.abattementSalaires.max)}`);
  add('Prélèvements sociaux', pctS(a.prelevementsSociaux.general), pctS(b.prelevementsSociaux.general));
  add('Prélèvements sociaux assurance vie', pctS(a.prelevementsSociaux.assuranceVieFoncier), pctS(b.prelevementsSociaux.assuranceVieFoncier));
  for (const y of new Set([...Object.keys(a.per.caps), ...Object.keys(b.per.caps)])) {
    const ca = (a.per.caps as Record<string, { min: number; max: number }>)[y];
    const cb = (b.per.caps as Record<string, { min: number; max: number }>)[y];
    add(`Plafond PER ${y}`, ca ? `${eurS(ca.min)} – ${eurS(ca.max)}` : '—', cb ? `${eurS(cb.min)} – ${eurS(cb.max)}` : '—');
  }
  add('Dons 75 % (plafond)', eurS(a.dons.aidePersonnes.cap), eurS(b.dons.aidePersonnes.cap));
  const names: Record<string, string> = { livretA: 'Livret A', ldds: 'LDDS', lep: 'LEP', cel: 'CEL' };
  for (const k of Object.keys(names)) {
    const la = livretRate(a, k); const lb = livretRate(b, k);
    add(names[k], la ? pctS(la.rate) : '—', lb ? pctS(lb.rate) : '—');
  }
  add('Liste TTF', `${a.ttf.year} (${a.ttf.count} sociétés)`, `${b.ttf.year} (${b.ttf.count} sociétés)`);
  return out;
}

/** Revision dates that have passed while the file still shows older values. */
export function overdueRevisions(r: Rates, today = new Date()): string[] {
  const out: string[] = [];
  const iso = today.toISOString().slice(0, 10);
  if (r.livrets.nextRevision && iso >= r.livrets.nextRevision) out.push(`Livrets : révision du ${r.livrets.nextRevision.split('-').reverse().join('/')} pas encore confirmée`);
  if (today.getFullYear() > r.impot.year) out.push(`Barème ${today.getFullYear()} pas encore publié dans le fichier`);
  return out;
}

export type RatesStatus = 'idle' | 'checking' | 'ok' | 'pending' | 'offline';

/** State of the official rates: applied version, newest version found, and what would change. */
export function useRates() {
  const [applied, setApplied] = useState<Rates>(appliedRates);
  const [remote, setRemote] = useState<Rates | null>(() => read<{ at: number; rates: Rates }>(REMOTE_KEY)?.rates ?? null);
  const [checkedAt, setCheckedAt] = useState<number | null>(() => read<{ at: number }>(REMOTE_KEY)?.at ?? null);
  const [status, setStatus] = useState<RatesStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  const check = useCallback(async () => {
    setStatus('checking');
    setError(null);
    try {
      const resp = await fetch('/api/rates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json?.error ?? `erreur ${resp.status}`);
      if (json?.schema !== 1) throw new Error('format de fichier inconnu');
      const at = Date.now();
      write(REMOTE_KEY, { at, rates: json });
      setRemote(json as Rates);
      setCheckedAt(at);
      setStatus('ok');
    } catch (e) {
      setError(said(e));
      setStatus('offline');
    }
  }, []);

  useEffect(() => {
    if (!checkedAt || Date.now() - checkedAt > CHECK_EVERY_MS) void check();
  }, [check, checkedAt]);

  const changes = remote && remote.verifiedAt !== applied.verifiedAt ? diffRates(applied, remote) : [];
  // A newer file with identical values only refreshes the "verified on" date.
  const newer = remote && remote.verifiedAt > applied.verifiedAt ? remote : null;

  /** Saves the newest file as applied (and the new TTF list if any); the caller updates the data. */
  const accept = useCallback(async (): Promise<Rates | null> => {
    if (!newer) return null;
    if (newer.ttf.year > TTF_YEAR) {
      const resp = await fetch('/api/rates', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: newer.ttf.file }) });
      if (resp.ok) write(TTF_LIST_KEY, await resp.json());
    }
    write(APPLIED_KEY, newer);
    setApplied(newer);
    return newer;
  }, [newer]);

  return {
    applied,
    remote,
    checkedAt,
    status: status === 'ok' || status === 'idle' ? (changes.length ? 'pending' : status) : status,
    error,
    changes,
    hasUpdate: !!newer,
    overdue: overdueRevisions(remote ?? applied),
    check,
    accept,
  } as const;
}

/** Where the user's data still differs from the applied official rates (e.g. a Livret A left at 3 %). */
export function stateDifferences(s: AppState, r: Rates): RateChange[] {
  const target = applyRatesToState(s, r);
  const out: RateChange[] = [];
  s.savingsAccounts.forEach((a, i) => {
    const t = target.savingsAccounts[i];
    if (t.rate !== a.rate) out.push({ label: `${a.name} (taux)`, before: pctS(a.rate), after: pctS(t.rate) });
  });
  const tp = s.taxParams; const np = target.taxParams;
  if (JSON.stringify(tp.brackets.map((b) => [b.rate, b.limit])) !== JSON.stringify(np.brackets.map((b) => [b.rate, b.limit])))
    out.push({ label: 'Barème du simulateur', before: tp.paramsYear ? `barème ${tp.paramsYear}` : 'ancien barème', after: `barème ${np.paramsYear}` });
  if (tp.socialContrib !== np.socialContrib) out.push({ label: 'Prélèvements sociaux du simulateur', before: pctS(tp.socialContrib), after: pctS(np.socialContrib) });
  if (tp.perCapMin !== np.perCapMin || tp.perCapMax !== np.perCapMax)
    out.push({ label: 'Plafond PER du simulateur', before: `${eurS(tp.perCapMin)} – ${eurS(tp.perCapMax)}`, after: `${eurS(np.perCapMin)} – ${eurS(np.perCapMax)}` });
  if (tp.decoteForfaitSeul !== np.decoteForfaitSeul || tp.decoteTaux !== np.decoteTaux)
    out.push({ label: 'Décote', before: `${eurS(tp.decoteForfaitSeul)} − ${pctS(tp.decoteTaux)}`, after: `${eurS(np.decoteForfaitSeul)} − ${pctS(np.decoteTaux)}` });
  for (const [k, v] of Object.entries(s.brokerTaxConfig)) {
    const n = (target.brokerTaxConfig as Record<string, { socialContrib: number }>)[k];
    if (n && n.socialContrib !== v.socialContrib) out.push({ label: `Prélèvements sociaux ${k}`, before: pctS(v.socialContrib), after: pctS(n.socialContrib) });
  }
  return out;
}
