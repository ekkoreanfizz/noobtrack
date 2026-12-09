import { useEffect, useRef, useState } from 'react';
import type { AppState, BudgetExpense, Holding, MultiYearState } from '@/types';
import { defaultYearState } from '@/defaults';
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
  return migrated as unknown as Holding;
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

  if (!Array.isArray(obj.savingsAccounts)) obj.savingsAccounts = defaults.savingsAccounts;
  if (!Array.isArray(obj.realEstateAssets)) obj.realEstateAssets = defaults.realEstateAssets;
  if (!obj.savingsMatrix) obj.savingsMatrix = defaults.savingsMatrix;
  if (typeof obj.savingsGoal !== 'number') obj.savingsGoal = 15000;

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
  if (!Array.isArray(obj.savingsDeposits)) obj.savingsDeposits = [];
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
        decoteSeuil: typeof tp.decoteSeuil === 'number' ? tp.decoteSeuil : def.decoteSeuil,
        decoteReducer: typeof tp.decoteReducer === 'number' ? tp.decoteReducer : def.decoteReducer,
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

  // Normalise legacy non-UUID ids (kept from the former online sync; harmless locally)
  if (Array.isArray(obj.holdings)) obj.holdings = obj.holdings.map((h: Holding) => ({ ...h, id: ensureUuid(h.id) }));
  if (Array.isArray(obj.envelopes)) obj.envelopes = obj.envelopes.map((e) => ({ ...e, id: ensureUuid(e.id) }));
  if (Array.isArray(obj.savingsAccounts)) obj.savingsAccounts = obj.savingsAccounts.map((a) => ({ ...a, id: ensureUuid(a.id) }));
  if (Array.isArray(obj.realEstateAssets)) obj.realEstateAssets = obj.realEstateAssets.map((a) => ({ ...a, id: ensureUuid(a.id) }));
  if (Array.isArray(obj.brokerEnvelopes)) obj.brokerEnvelopes = obj.brokerEnvelopes.map((e) => ({ ...e, id: ensureUuid(e.id) }));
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
    };
  }

  const year = new Date().getFullYear();
  const oldState = migrateAppState(raw);
  return {
    years: { [year]: oldState },
    currentYear: year,
  };
}

export function useLocalStorage<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) {
        const parsed = JSON.parse(raw);
        if (key === 'fin-tracker-v1' || key.startsWith('fin-tracker-v2')) return migrateToMultiYear(parsed) as unknown as T;
        if (Array.isArray(initial)) return (Array.isArray(parsed) ? parsed : initial) as unknown as T;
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
    } catch {
      /* ignore */
    }
  }, [key, value]);

  return [value, setValue];
}
