import { upgradeLegacyExposure } from '@/exposure';
import { useEffect, useRef, useState } from 'react';
import type { AppState, BrokerEnvelope, BrokerOrder, BudgetExpense, EmployeePlanKind, Holding, MultiYearState } from '@/types';
import { defaultYearState } from '@/defaults';
import { unsaved } from '@/backup';
import type { DcaSchedule } from '@/types';

function migrateHolding(h: Partial<Holding>): Holding {
  const migrated = { ...h };
  if (!Array.isArray(migrated.sectors)) {
    const sector = (migrated as unknown as { sector?: string }).sector;
    (migrated as unknown as { sectors?: string[] }).sectors = sector ? [sector] : [];
    delete (migrated as unknown as { sector?: string }).sector;
  }
  if (migrated.dividend === undefined) migrated.dividend = 0;
  if (!Array.isArray(migrated.regions)) migrated.regions = [];
  return upgradeLegacyExposure(migrated as unknown as Holding);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function ensureUuid(id: string | undefined): string {
  if (id && UUID_RE.test(id)) return id;
  return crypto.randomUUID();
}

function migrateAppState(raw: unknown): AppState {
  const obj = raw as Partial<AppState>;
  const defaults = defaultYearState(2026);

  if (Array.isArray(obj.envelopes)) {
    obj.envelopes = obj.envelopes.filter(
      (e) => e.kind === 'investissement' || e.kind === 'entreprise' || e.kind === 'immobilier',
    ) as AppState['envelopes'];
  } else {
    obj.envelopes = defaults.envelopes;
  }

  // Employee savings used to be a balance on "entreprise" envelopes: they become plans.
  if (!Array.isArray(obj.employeePlans)) {
    const kindOf = (n: string): EmployeePlanKind => (/per\s*col|pereco|per\s*(d.)?entreprise/i.test(n) ? 'PER collectif' : /perco/i.test(n) ? 'PERCO' : /\bpee\b/i.test(n) ? 'PEE' : /\bpei\b/i.test(n) ? 'PEI' : 'Autre');
    obj.employeePlans = (obj.envelopes ?? []).filter((e) => e.kind === 'entreprise' && (e.balance || 0) > 0)
      .map((e) => ({ id: e.id, name: e.name, kind: kindOf(e.name), balance: e.balance }));
    obj.envelopes = (obj.envelopes ?? []).filter((e) => e.kind !== 'entreprise');
  }
  if (!Array.isArray(obj.employeeMoves)) obj.employeeMoves = [];

  if (!Array.isArray(obj.savingsAccounts)) obj.savingsAccounts = defaults.savingsAccounts;
  if (!Array.isArray(obj.realEstateAssets)) obj.realEstateAssets = defaults.realEstateAssets;
  if (!obj.savingsMatrix) obj.savingsMatrix = defaults.savingsMatrix;
  if (typeof obj.savingsGoal !== 'number') obj.savingsGoal = 0;

  if (Array.isArray(obj.holdings)) {
    obj.holdings = obj.holdings.map(migrateHolding);
  } else {
    obj.holdings = defaults.holdings;
  }

  if (!Array.isArray(obj.snapshots)) obj.snapshots = [];
  if (typeof obj.snapshotHour !== 'number') obj.snapshotHour = 16;
  if (!obj.allocationTargets) obj.allocationTargets = defaults.allocationTargets;
  if (!Array.isArray(obj.transactions)) obj.transactions = defaults.transactions;
  if (typeof obj.monthlyIncome !== 'number') obj.monthlyIncome = defaults.monthlyIncome;
  if (!Array.isArray(obj.incomeSources)) obj.incomeSources = defaults.incomeSources;
  if (!Array.isArray(obj.budgetExpenses)) obj.budgetExpenses = defaults.budgetExpenses;
  else {
    const fixedCats = new Set(['Loyer', 'Énergie', 'Eau', 'Assurances', 'Internet/Tél', 'Impôts', 'Crédits', 'Autre Fixe']);
    obj.budgetExpenses = obj.budgetExpenses.map((e) => {
      if (e.kind === 'fixe' || e.kind === 'courante') return e;
      // Legacy entries had no kind: infer it from the category.
      const inferred: BudgetExpense['kind'] = fixedCats.has(e.category) ? 'fixe' : 'courante';
      return { ...e, kind: inferred };
    });
  }
  if (!Array.isArray(obj.budgetSavings)) obj.budgetSavings = defaults.budgetSavings;
  if (!obj.budgetMonths) obj.budgetMonths = {};

  if (!Array.isArray(obj.brokerEnvelopes)) obj.brokerEnvelopes = defaults.brokerEnvelopes;
  if (!Array.isArray(obj.brokerOrders)) obj.brokerOrders = [];

  // Positions now come from the orders only. A legacy line with a quantity but no
  // order (older versions, or the former online sync) becomes an opening buy order
  // at its PRU, dated today, so it keeps showing everywhere with the same figures.
  {
    const orders = obj.brokerOrders as BrokerOrder[];
    const envs = obj.brokerEnvelopes as BrokerEnvelope[];
    const today = new Date().toISOString().slice(0, 10);
    for (const h of (obj.holdings ?? []) as Holding[]) {
      if (!(h.qty > 0)) continue;
      let envId = h.envelopeId;
      if (!envId || !envs.some((e) => e.id === envId)) {
        if (envs.length === 0) envs.push({ id: crypto.randomUUID(), name: 'Compte-titres', kind: 'CTO', cash: 0 });
        envId = envs[0].id;
        h.envelopeId = envId;
      }
      if (!orders.some((o) => o.ticker === h.ticker && o.envelopeId === envId)) {
        orders.push({ id: crypto.randomUUID(), date: today, side: 'buy', ticker: h.ticker, name: h.name, isin: h.isin, qty: h.qty, price: h.pru, envelopeId: envId, fees: 0, ttf: 0 });
      }
    }
  }
  if (!Array.isArray(obj.savingsDeposits)) obj.savingsDeposits = [];
  if (!Array.isArray(obj.dividends)) obj.dividends = [];
  if (!obj.brokerTaxConfig) obj.brokerTaxConfig = defaults.brokerTaxConfig;
  if (!obj.brokerFeeProfiles) obj.brokerFeeProfiles = defaults.brokerFeeProfiles;
  if (!Array.isArray(obj.dcaSchedules)) obj.dcaSchedules = [];
  if (!Array.isArray(obj.customFixedCategories)) obj.customFixedCategories = [];
  if (!Array.isArray(obj.customVariableCategories)) obj.customVariableCategories = [];
  if (!obj.taxParams) obj.taxParams = defaults.taxParams;
  else {
    const tp = obj.taxParams as unknown as Record<string, unknown>;
    const def = defaults.taxParams;
    if (!tp.abattements) {
      const oldRate = typeof tp.abattement === 'number' ? tp.abattement : 10;
      const oldMin = typeof tp.abattementMin === 'number' ? tp.abattementMin : 495;
      const oldMax = typeof tp.abattementMax === 'number' ? tp.abattementMax : 14171;
      (obj as { taxParams: typeof def }).taxParams = {
        brackets: (tp.brackets as typeof def.brackets) ?? def.brackets,
        abattements: {
          salarie: { rate: oldRate, min: oldMin, max: oldMax, hasMin: true, hasMax: true, label: 'Abattement forfaitaire frais professionnels (salarié)' },
          micro_bnc: { rate: 34, min: 0, max: 0, hasMin: false, hasMax: false, label: 'Abattement Micro-BNC (professions libérales)' },
          micro_bic: { rate: 71, min: 305, max: 0, hasMin: true, hasMax: false, label: 'Abattement Micro-BIC (vente de marchandises)' },
          reel_controlee: { rate: 0, min: 0, max: 0, hasMin: false, hasMax: false, label: "Régime réel / Déclaration contrôlée (pas d'abattement forfaitaire)" },
        },
        decoteForfaitSeul: def.decoteForfaitSeul,
        decoteForfaitCouple: def.decoteForfaitCouple,
        decoteTaux: def.decoteTaux,
        socialContrib: typeof tp.socialContrib === 'number' ? tp.socialContrib : def.socialContrib,
        perCapRate: typeof tp.perCapRate === 'number' ? tp.perCapRate : def.perCapRate,
        perCapMin: typeof tp.perCapMin === 'number' ? tp.perCapMin : def.perCapMin,
        perCapMax: typeof tp.perCapMax === 'number' ? tp.perCapMax : def.perCapMax,
        dons75Rate: typeof tp.dons75Rate === 'number' ? tp.dons75Rate : def.dons75Rate,
        dons75Cap: typeof tp.dons75Cap === 'number' ? tp.dons75Cap : def.dons75Cap,
        dons66Rate: typeof tp.dons66Rate === 'number' ? tp.dons66Rate : def.dons66Rate,
        dons66CapRate: typeof tp.dons66CapRate === 'number' ? tp.dons66CapRate : def.dons66CapRate,
      };
    }
  }

  // The former décote (seuil × fraction) no longer matches the law: switch to forfait − 45,25 %.
  if (obj.taxParams && typeof (obj.taxParams as Partial<typeof defaults.taxParams>).decoteForfaitSeul !== 'number') {
    obj.taxParams = {
      ...obj.taxParams,
      decoteForfaitSeul: defaults.taxParams.decoteForfaitSeul,
      decoteForfaitCouple: defaults.taxParams.decoteForfaitCouple,
      decoteTaux: defaults.taxParams.decoteTaux,
    };
  }

  // Normalise legacy non-UUID ids (kept from the former online sync; harmless locally)
  if (Array.isArray(obj.holdings)) obj.holdings = obj.holdings.map((h: Holding) => ({ ...h, id: ensureUuid(h.id) }));
  if (Array.isArray(obj.envelopes)) obj.envelopes = obj.envelopes.map((e) => ({ ...e, id: ensureUuid(e.id) }));
  if (Array.isArray(obj.savingsAccounts)) {
    const remap = new Map<string, string>();
    obj.savingsAccounts = obj.savingsAccounts.map((a) => {
      const id = ensureUuid(a.id);
      if (id !== a.id) remap.set(a.id, id);
      return { ...a, id };
    });
    if (remap.size > 0 && Array.isArray(obj.savingsDeposits)) {
      obj.savingsDeposits = obj.savingsDeposits.map((d) => (remap.has(d.accountId) ? { ...d, accountId: remap.get(d.accountId)! } : d));
    }
  }
  if (Array.isArray(obj.realEstateAssets)) obj.realEstateAssets = obj.realEstateAssets.map((a) => ({ ...a, id: ensureUuid(a.id) }));
  if (Array.isArray(obj.brokerEnvelopes)) {
    // A regenerated envelope id must be carried to everything that points at it,
    // or its orders, lines and DCA plans end up attached to nothing.
    const remap = new Map<string, string>();
    obj.brokerEnvelopes = obj.brokerEnvelopes.map((e) => {
      const id = ensureUuid(e.id);
      if (id !== e.id) remap.set(e.id, id);
      return { ...e, id };
    });
    if (remap.size > 0) {
      const fix = <T extends { envelopeId?: string }>(x: T): T => (x.envelopeId && remap.has(x.envelopeId) ? { ...x, envelopeId: remap.get(x.envelopeId)! } : x);
      if (Array.isArray(obj.holdings)) obj.holdings = obj.holdings.map(fix);
      if (Array.isArray(obj.brokerOrders)) obj.brokerOrders = obj.brokerOrders.map(fix);
      if (Array.isArray(obj.dcaSchedules)) obj.dcaSchedules = obj.dcaSchedules.map(fix);
      if (Array.isArray(obj.dividends)) obj.dividends = obj.dividends.map(fix);
    }
  }
  if (Array.isArray(obj.brokerOrders)) obj.brokerOrders = obj.brokerOrders.map((o) => ({ ...o, id: ensureUuid(o.id) }));
  if (Array.isArray(obj.dcaSchedules)) obj.dcaSchedules = obj.dcaSchedules.map((d: DcaSchedule) => ({ ...d, id: ensureUuid(d.id) }));

  return obj as AppState;
}

function migrateToMultiYear(raw: unknown): MultiYearState {
  const obj = raw as Partial<MultiYearState> & Partial<AppState>;

  if (obj.years && typeof obj.years === 'object' && typeof obj.currentYear === 'number') {
    const years: Record<number, AppState> = {};
    for (const [k, v] of Object.entries(obj.years)) {
      years[Number(k)] = migrateAppState(v);
    }
    return {
      years,
      currentYear: obj.currentYear,
      ...(obj.demo ? { demo: true } : {}),
    };
  }

  const year = new Date().getFullYear();
  const oldState = migrateAppState(raw);
  return {
    years: { [year]: oldState },
    currentYear: year,
  };
}

/** Fired when saving in the browser fails (storage full) and again when it works again. */
export const STORAGE_FULL_EVENT = 'noobtrack:storage-full';
export let storageFull = false;

export function useLocalStorage<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) {
        const parsed = JSON.parse(raw);
        if (key === 'fin-tracker-v1' || key.startsWith('fin-tracker-v2')) return migrateToMultiYear(parsed) as unknown as T;
        if (Array.isArray(initial)) return (Array.isArray(parsed) ? parsed : initial) as unknown as T;
        // A number, text or yes/no is kept as it is (spreading it would give an empty object).
        if (initial === null || typeof initial !== 'object') return (typeof parsed === typeof initial || initial === null ? parsed : initial) as T;
        return { ...(initial as object), ...parsed } as T;
      }
    } catch {
      /* ignore */
    }
    return initial;
  });

  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(value));
      unsaved.delete(key);
      if (storageFull && unsaved.size === 0) { storageFull = false; window.dispatchEvent(new Event(STORAGE_FULL_EVENT)); }
    } catch {
      // Browser storage full (or blocked): the change would be lost at the next launch. Say so.
      unsaved.set(key, value);
      storageFull = true;
      window.dispatchEvent(new Event(STORAGE_FULL_EVENT));
    }
  }, [key, value]);

  return [value, setValue];
}
