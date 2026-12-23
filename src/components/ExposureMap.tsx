import { currentUiZoom } from '@/uiZoom';
import { useMemo, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import world from 'world-atlas/countries-110m.json';
import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { exposureOf, UNKNOWN } from '@/exposure';
import { eur0, fr } from '@/format';
import { continentOf, ISO } from '@/continents';

const BY_ISO = Object.fromEntries(Object.entries(ISO).map(([k, v]) => [v, k]));

const W = 760, H = 380;
/** Light blue → deep blue: the more money in a country, the darker (chosen with Aubin in 1.9.0). */
const SCALE: [number, number, number][] = [[219, 233, 239], [91, 147, 173], [29, 74, 97]];
export const MAP_BLUE = '#5b93ad';
function blueAt(t: number): string {
  const x = Math.max(0, Math.min(1, t)), k = x < 0.5 ? 0 : 1, u = x < 0.5 ? x * 2 : (x - 0.5) * 2;
  return `rgb(${SCALE[k].map((a, i) => Math.round(a + (SCALE[k + 1][i] - a) * u)).join(',')})`;
}
const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const shapes = (feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection<GeoJSON.Geometry, { name: string }>).features
  .filter((f) => f.id !== '010'); // Antarctica

const CONTINENT_COLORS: Record<string, string> = {
  Europe: 'rgb(var(--brand))', 'Amérique du Nord': 'rgb(var(--accent-blue))', 'Asie-Pacifique': 'rgb(var(--accent-teal))',
  'Amérique latine': 'rgb(var(--accent-amber))', 'Afrique, Moyen-Orient': 'rgb(var(--accent-violet))', Autres: 'rgb(var(--cash))',
};

type Zoom = 'monde' | 'europe';
/** Shapes of each view, computed once. A country under 40 px² is too small to see: it also gets a bubble. */
const VIEWS: Record<Zoom, { key: string; id: string; d: string; small: boolean; cx: number; cy: number }[]> = (() => {
  const make = (frame: GeoJSON.FeatureCollection) => {
    const projection = geoNaturalEarth1().fitSize([W, H], frame);
    const pathOf = geoPath(projection);
    // Some territories (Kosovo, Somaliland…) have no ISO code: keyed by position.
    return shapes.map((f, i) => {
      const [cx, cy] = pathOf.centroid(f);
      return { key: `${f.id ?? 'x'}-${i}`, id: String(f.id ?? ''), d: pathOf(f) ?? '', small: pathOf.area(f) < 40, cx, cy };
    });
  };
  return {
    monde: make({ type: 'FeatureCollection', features: shapes }),
    // A lon/lat box, not the countries: France's shape also holds French Guiana, which would pull the frame
    // to South America. The ring turns clockwise, as d3 wants for "the inside of the box".
    europe: make({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[-11, 35], [-11, 61], [30, 61], [30, 35], [-11, 35]]] } }] }),
  };
})();

/**
 * Where the money is invested, country by country: the darker, the bigger the share.
 * Hover a country (or its line in the list, through `hover`) for its figures, click it for its lines.
 */
export default function ExposureMap({ positions, holdings, hover, onHover, continents: showContinents = false }: {
  positions: ComputedPosition[]; holdings: Holding[]; hover?: string | null; onHover?: (c: string | null) => void;
  /** The continents' bar under the map (left out of the 1.9.0 layout: the list of countries says it). */
  continents?: boolean;
}) {
  // Double-click pins the country's bubble, with the lines that invest there.
  const [pin, setPin] = useState<{ c: string; x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState<Zoom>('monde');
  const [tip, setTip] = useState<{ c: string; x: number; y: number } | null>(null);
  const { byCountry, total } = useMemo(() => {
    const m = new Map<string, { value: number; lines: Map<string, number> }>();
    let t = 0;
    for (const p of positions) {
      const h = holdings.find((x) => x.ticker === p.ticker && x.envelopeId === p.envelopeId);
      for (const [c, pct] of Object.entries(exposureOf(h).countries)) {
        const v = (p.value * pct) / 100;
        if (!m.has(c)) m.set(c, { value: 0, lines: new Map() });
        const e = m.get(c)!;
        e.value += v;
        e.lines.set(p.name, (e.lines.get(p.name) ?? 0) + v);
      }
      t += p.value;
    }
    return { byCountry: m, total: t };
  }, [positions, holdings]);
  if (total <= 0) return <p className="py-2 text-sm text-ink-faint">Rien à afficher pour l’instant.</p>;

  const max = Math.max(...[...byCountry].filter(([c]) => ISO[c]).map(([, v]) => v.value), 1);
  const share = (c: string) => (byCountry.get(c)?.value ?? 0) / total;
  // Countries with nothing stay pale; the smallest share starts well darker, so it never blends with them.
  const fill = (v: number) => (v > 0 ? blueAt(Math.sqrt(v / max)) : 'rgb(var(--line-soft))');
  const off = [...byCountry].filter(([c, v]) => !ISO[c] && v.value > 0.005).sort((a, b) => b[1].value - a[1].value);
  const lit = pin?.c ?? tip?.c ?? hover ?? null;
  const shown = VIEWS[zoom];

  const continents = new Map<string, number>();
  for (const [c, v] of byCountry) if (c !== UNKNOWN) continents.set(continentOf(c), (continents.get(continentOf(c)) ?? 0) + v.value);
  const unknown = byCountry.get(UNKNOWN)?.value ?? 0;
  const contList = [...continents].sort((a, b) => (a[0] === 'Autres' ? 1 : b[0] === 'Autres' ? -1 : b[1] - a[1]));

  const enter = (name: string, e: React.MouseEvent) => {
    const box = ((e.currentTarget as SVGGraphicsElement).ownerSVGElement ?? e.currentTarget).getBoundingClientRect();
    setTip({ c: name, x: (e.clientX - box.left) / currentUiZoom(), y: (e.clientY - box.top) / currentUiZoom() });
    onHover?.(name);
  };
  const leave = () => { setTip(null); onHover?.(null); };
  const events = (name: string | undefined, v: number) => (name && v > 0 ? {
    onMouseMove: (e: React.MouseEvent) => enter(name, e), onMouseLeave: leave,
    onDoubleClick: (e: React.MouseEvent) => {
      const box = ((e.currentTarget as SVGGraphicsElement).ownerSVGElement ?? e.currentTarget).getBoundingClientRect();
      setPin(pin?.c === name ? null : { c: name, x: (e.clientX - box.left) / currentUiZoom(), y: (e.clientY - box.top) / currentUiZoom() });
    },
  } : {});
  const bubble = pin ?? tip;
  const sel = pin?.c ?? null;

  return (
    <div>
      <div className="mb-1 flex justify-end">
        <div role="group" aria-label="Cadrage de la carte" className="flex rounded-lg bg-bg-hover p-0.5 text-xs">
          {(['monde', 'europe'] as Zoom[]).map((z) => (
            <button key={z} onClick={() => setZoom(z)} aria-pressed={zoom === z}
              className={`rounded-md px-2.5 py-1 transition ${zoom === z ? 'bg-bg-card font-semibold text-ink shadow-sm' : 'text-ink-muted hover:text-ink'}`}>
              {z === 'monde' ? 'Monde' : 'Europe'}
            </button>
          ))}
        </div>
      </div>
      <div className="relative select-none" onKeyDown={(e) => { if (e.key === 'Escape') setPin(null); }}>
        <svg onClick={(e) => { if (e.target === e.currentTarget) setPin(null); }} viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Carte ${zoom === 'monde' ? 'du monde' : 'de l’Europe'} de l’exposition par pays`}>
          {shown.map((p) => {
            const name = BY_ISO[p.id];
            const v = name ? byCountry.get(name)?.value ?? 0 : 0;
            const dim = lit && name !== lit && v > 0;
            return (
              <path key={p.key} d={p.d} data-country={v > 0 ? name : undefined} {...events(name, v)} fill={fill(v)} stroke={v > 0 ? 'rgb(var(--bg-card))' : 'rgb(var(--line-strong))'} strokeWidth={v > 0 ? 0.6 : 0.4}
                opacity={dim ? 0.45 : 1} className={v > 0 ? 'cursor-pointer transition-opacity' : ''}
                style={sel === name || lit === name ? { stroke: 'rgb(var(--ink))', strokeWidth: 1.2 } : undefined} />
            );
          })}
          {zoom === 'monde' && shown.filter((p) => p.small && BY_ISO[p.id] && (byCountry.get(BY_ISO[p.id])?.value ?? 0) > 0).map((p) => {
            const name = BY_ISO[p.id];
            const v = byCountry.get(name)!.value;
            return (
              <circle key={`b-${p.key}`} cx={p.cx} cy={p.cy} r={3.5 + Math.sqrt(share(name) * 100) * 1.7} {...events(name, v)}
                fill={fill(v)} stroke={lit === name ? 'rgb(var(--ink))' : 'rgb(var(--bg-card))'} strokeWidth={lit === name ? 1.4 : 1}
                opacity={lit && lit !== name ? 0.45 : 1} className="cursor-pointer" />
            );
          })}
        </svg>
        {bubble && byCountry.get(bubble.c) && (
          <div className={`num absolute z-10 min-w-[170px] rounded-lg border border-line bg-bg-card px-3 py-2 text-xs leading-relaxed shadow-lg ${pin ? 'max-w-[360px]' : 'pointer-events-none'}`}
            style={{ left: bubble.x + 14, top: bubble.y + 14, transform: bubble.x > 420 ? 'translateX(calc(-100% - 28px))' : undefined }}>
            <div className="flex items-start justify-between gap-3">
              <div className="text-[13px] font-semibold text-ink">{bubble.c}</div>
              {pin && <button onClick={() => setPin(null)} aria-label="Fermer" className="-mr-1 rounded px-1 text-ink-muted hover:text-ink">×</button>}
            </div>
            <div className="text-ink">{fr(share(bubble.c) * 100, 1)}&nbsp;% · {eur0(byCountry.get(bubble.c)!.value)}</div>
            {pin ? (
              <ul className="mt-1.5 space-y-0.5 border-t border-line pt-1.5">
                {[...byCountry.get(bubble.c)!.lines].sort((a, b) => b[1] - a[1]).map(([n, v]) => (
                  <li key={n} className="flex justify-between gap-3"><span className="min-w-0 truncate text-ink" title={n}>{n}</span><span className="shrink-0 text-ink-muted">{eur0(v)}</span></li>
                ))}
              </ul>
            ) : (
              <div className="text-ink-muted">{byCountry.get(bubble.c)!.lines.size} ligne{byCountry.get(bubble.c)!.lines.size > 1 ? 's' : ''} · double-clic pour le détail</div>
            )}
          </div>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-muted">
        <span className="flex items-center gap-1.5">
          0&nbsp;%
          <span className="h-2 w-28 rounded" style={{ background: `linear-gradient(90deg, ${blueAt(0)}, ${blueAt(0.5)}, ${blueAt(1)})` }} />
          {fr((max / total) * 100, 0)}&nbsp;%
        </span>
        {zoom === 'monde' && <span>Les petits pays sont agrandis en bulle.</span>}
      </div>
      {showContinents && contList.length > 0 && (
        <div className="mt-3">
          <div className="flex h-2.5 overflow-hidden rounded-full">
            {contList.map(([c, v]) => <div key={c} title={`${c} : ${fr((v / total) * 100, 1)} %`} style={{ width: `${(v / total) * 100}%`, background: CONTINENT_COLORS[c] }} />)}
            {unknown > 0.005 && <div title={`Non renseigné : ${fr((unknown / total) * 100, 1)} %`} style={{ width: `${(unknown / total) * 100}%`, background: 'rgb(var(--cash) / 0.45)' }} />}
          </div>
          <div className="num mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            {contList.map(([c, v]) => (
              <span key={c} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: CONTINENT_COLORS[c] }} />{c} <span className="text-ink">{fr((v / total) * 100, 1)}&nbsp;%</span></span>
            ))}
            {unknown > 0.005 && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm" style={{ background: 'rgb(var(--cash) / 0.45)' }} />Non renseigné <span className="text-ink">{fr((unknown / total) * 100, 1)}&nbsp;%</span></span>}
          </div>
        </div>
      )}
      {off.length > 0 && (
        <p className="num mt-2 text-xs text-ink-muted">
          {/* The list next to the map details these: one short sentence here. */}
          Hors carte : {[
            off.some(([c]) => c !== UNKNOWN) && `${fr((off.filter(([c]) => c !== UNKNOWN).reduce((t, [, v]) => t + v.value, 0) / total) * 100, 1)}\u00a0% non détaillé par les fonds`,
            off.some(([c]) => c === UNKNOWN) && `${fr(((off.find(([c]) => c === UNKNOWN)?.[1].value ?? 0) / total) * 100, 1)}\u00a0% non renseigné`,
          ].filter(Boolean).join(' · ')} (voir la liste).
        </p>
      )}
    </div>
  );
}
