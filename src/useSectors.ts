import { store } from '@/store';
import { useEffect, useMemo, useState } from 'react';
import { useRetry } from '@/useRetry';
import { fetchCandles, type Candle } from '@/priceStats';
import type { Zone } from '@/sectorRotation';
import { SECTOR_FUNDS } from '@/sectorFunds';
import { sectorView, type SectorValues } from '@/sectorMoves';

export interface ValueReading { values: SectorValues; date: string | null }
interface Kept extends ValueReading { at: number }
const KEY = 'noobtrack-secteurs-valeur';
const DAY = 24 * 3600 * 1000;
const kept = (): Partial<Record<Zone, Kept>> => { try { return JSON.parse(store.getItem(KEY) ?? '{}') ?? {}; } catch { return {}; } };

/** Valuations: once a day; the last ones read (with their date) when the source does not answer. */
async function readValues(zone: Zone): Promise<ValueReading | null> {
  const old = kept()[zone];
  if (old && Date.now() - old.at < DAY) return old;
  try {
    const r = await fetch('/api/secteurs-valeur', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zone }) });
    const json = r.ok ? await r.json() as ValueReading : null;
    if (!json?.values) return old ?? null;
    // An incomplete reading is shown but not kept: the missing pages are asked again next time.
    if (Object.keys(json.values).length > Object.keys(SECTOR_FUNDS[zone].funds).length) try { store.setItem(KEY, JSON.stringify({ ...kept(), [zone]: { ...json, at: Date.now() } })); } catch { /* storage full: read again next time */ }
    return json;
  } catch { return old ?? null; }
}

/** One reading at a time per zone. */
const reading = new Map<Zone, Promise<ValueReading | null>>();
function valuesOf(zone: Zone): Promise<ValueReading | null> {
  let p = reading.get(zone);
  if (!p) { p = readValues(zone).finally(() => reading.delete(zone)); reading.set(zone, p); }
  return p;
}

/** Prices (5 years) and valuations of a zone's sectors. `values`: undefined while they are read, null if unreadable. */
export function useSectors(zone: Zone) {
  const [candles, setCandles] = useState<{ zone: Zone; map: Record<string, Candle[]> } | null>(null);
  const [read, setRead] = useState<{ zone: Zone; v: ValueReading | null } | null>(null);
  const [failed, setFailed] = useState(false), again = useRetry();
  useEffect(() => {
    let live = true;
    setFailed(false);
    const z = SECTOR_FUNDS[zone];
    fetchCandles([z.market, ...Object.values(z.funds)]).then((res) => {
      if (!live) return;
      const map: Record<string, Candle[]> = {};
      for (const [t, r] of Object.entries(res)) if ('points' in r) map[t] = r.points;
      if (map[z.market]?.length) setCandles({ zone, map }); else setFailed(true);
    }).catch(() => { if (live) setFailed(true); });
    void valuesOf(zone).then((v) => { if (live) setRead({ zone, v }); });
    return () => { live = false; };
  }, [zone, again]);
  const values = read?.zone === zone ? read.v : undefined;
  const view = useMemo(() => (candles?.zone === zone ? sectorView(zone, candles.map, values?.values ?? null) : null), [candles, zone, values]);
  return { view, values, failed };
}
