import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(url, anonKey);

export interface SnapshotRow {
  id: string;
  snap_date: string;
  total_value: number;
  total_cost: number;
  dividends_annual: number;
  created_at: string;
}
