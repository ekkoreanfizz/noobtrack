/*
# Extend real_estate_assets with full property & loan details

1. New columns on `real_estate_assets`
- `kind` (text) — type de bien : "Résidence principale", "Investissement locatif", "Résidence secondaire", "Terrain", "Local commercial", "Autre". Defaults to "Résidence principale".
- `purchase_price` (numeric(14,2)) — prix d'acquisition du bien (€). Defaults to 0.
- `purchase_date` (date) — date d'achat du bien (nullable).
- `monthly_rent` (numeric(14,2)) — loyer mensuel perçu pour les biens locatifs (€). Defaults to 0.
- `monthly_charges` (numeric(14,2)) — charges mensuelles (copro, taxe foncière mensualisée, etc.) (€). Defaults to 0.
- `loan_initial_capital` (numeric(14,2)) — capital emprunté initial (€). Defaults to 0.
- `loan_rate` (numeric(6,3)) — taux d'intérêt annuel du crédit (%). Defaults to 0.
- `loan_duration_months` (int) — durée du crédit en mois. Defaults to 0.
- `loan_monthly_payment` (numeric(14,2)) — mensualité hors assurance (€). Defaults to 0.
- `loan_monthly_insurance` (numeric(14,2)) — mensualité d'assurance (€). Defaults to 0.
- `remaining_credit` est conservé : c'est le capital restant dû, désormais calculable ou saisi.
- `updated_at` (timestamptz) — horodatage de dernière modification.

2. Notes
- `remaining_credit` already exists; it now represents the outstanding loan capital (capital restant dû),
  which can be manually set or recomputed from the loan parameters.
- All new columns have safe defaults so existing rows and existing app inserts remain valid.
- No data loss: only ADD COLUMN / ALTER operations, no drops, no type changes, no renames.
- RLS already enabled with anon+authenticated full CRUD (single-tenant app, intentionally shared). Unchanged.

3. Idempotency
- Each ADD COLUMN is wrapped in `IF NOT EXISTS` via a DO block.
*/

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'kind') THEN
    ALTER TABLE real_estate_assets ADD COLUMN kind text NOT NULL DEFAULT 'Résidence principale';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'purchase_price') THEN
    ALTER TABLE real_estate_assets ADD COLUMN purchase_price numeric(14,2) NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'purchase_date') THEN
    ALTER TABLE real_estate_assets ADD COLUMN purchase_date date;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'monthly_rent') THEN
    ALTER TABLE real_estate_assets ADD COLUMN monthly_rent numeric(14,2) NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'monthly_charges') THEN
    ALTER TABLE real_estate_assets ADD COLUMN monthly_charges numeric(14,2) NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'loan_initial_capital') THEN
    ALTER TABLE real_estate_assets ADD COLUMN loan_initial_capital numeric(14,2) NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'loan_rate') THEN
    ALTER TABLE real_estate_assets ADD COLUMN loan_rate numeric(6,3) NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'loan_duration_months') THEN
    ALTER TABLE real_estate_assets ADD COLUMN loan_duration_months int NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'loan_monthly_payment') THEN
    ALTER TABLE real_estate_assets ADD COLUMN loan_monthly_payment numeric(14,2) NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'loan_monthly_insurance') THEN
    ALTER TABLE real_estate_assets ADD COLUMN loan_monthly_insurance numeric(14,2) NOT NULL DEFAULT 0;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'real_estate_assets' AND column_name = 'updated_at') THEN
    ALTER TABLE real_estate_assets ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
  END IF;
END $$;
