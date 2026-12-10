import { useMemo, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import world from 'world-atlas/countries-110m.json';
import type { Holding } from '@/types';
import type { ComputedPosition } from '@/positions';
import { exposureOf, UNKNOWN } from '@/exposure';
import { eur0, fr } from '@/format';

/** The app's country names → ISO 3166 numeric codes used by world-atlas (checked against the file). */
const ISO: Record<string, string> = {
  France: '250', 'États-Unis': '840', Allemagne: '276', 'Pays-Bas': '528', 'Royaume-Uni': '826', Suisse: '756', Italie: '380',
  Espagne: '724', Belgique: '056', Irlande: '372', Luxembourg: '442', Suède: '752', Danemark: '208', Norvège: '578', Finlande: '246',
  Autriche: '040', Portugal: '620', Pologne: '616', Grèce: '300', Canada: '124', Japon: '392', Australie: '036', Chine: '156',
  Taïwan: '158', 'Corée du Sud': '410', Inde: '356', Brésil: '076', Mexique: '484', 'Afrique du Sud': '710', 'Arabie saoudite': '682',
  'Émirats arabes unis': '784', Malaisie: '458', Thaïlande: '764', Indonésie: '360',
};
const BY_ISO = Object.fromEntries(Object.entries(ISO).map(([k, v]) => [v, k]));

const W = 760, H = 380;
const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const shapes = (feature(topo, topo.objects.countries) as unknown as GeoJSON.FeatureCollection<GeoJSON.Geometry, { name: string }>).features
  .filter((f) => f.id !== '010'); // Antarctica

/** Continent of each country of the map, for the bar under it. */
const CONTINENT: Record<string, string> = {
  'États-Unis': 'Amérique du Nord', Canada: 'Amérique du Nord', Mexique: 'Amérique latine', Brésil: 'Amérique latine',
  Japon: 'Asie-Pacifique', Australie: 'Asie-Pacifique', Chine: 'Asie-Pacifique', Taïwan: 'Asie-Pacifique', 'Corée du Sud': 'Asie-Pacifique', Inde: 'Asie-Pacifique',
  Malaisie: 'Asie-Pacifique', Thaïlande: 'Asie-Pacifique', Indonésie: 'Asie-Pacifique',
  'Afrique du Sud': 'Afrique, Moyen-Orient', 'Arabie saoudite': 'Afrique, Moyen-Orient', 'Émirats arabes unis': 'Afrique, Moyen-Orient',
};
const continentOf = (c: string) => (CONTINENT[c] ?? (ISO[c] ? 'Europe' : 'Autres'));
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
export default function ExposureMap({ positions, holdings, hover, onHover }: {
  positions: ComputedPosition[]; holdings: Holding[]; hover?: string | null; onHover?: (c: string | null) => void;
}) {
  const [sel, setSel] = useState<string | null>(null);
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
  const fill = (v: number) => (v > 0 ? `rgb(var(--brand) / ${(0.16 + 0.84 * Math.sqrt(v / max)).toFixed(2)})` : 'rgb(var(--line))');
  const off = [...byCountry].filter(([c, v]) => !ISO[c] && v.value > 0.005).sort((a, b) => b[1].value - a[1].value);
  const detail = sel ? byCountry.get(sel) : undefined;
  const lit = tip?.c ?? hover ?? null;
  const shown = VIEWS[zoom];

  const continents = new Map<string, number>();
  for (const [c, v] of byCountry) if (c !== UNKNOWN) continents.set(continentOf(c), (continents.get(continentOf(c)) ?? 0) + v.value);
  const unknown = byCountry.get(UNKNOWN)?.value ?? 0;
  const contList = [...continents].sort((a, b) => (a[0] === 'Autres' ? 1 : b[0] === 'Autres' ? -1 : b[1] - a[1]));

  const enter = (name: string, e: React.MouseEvent) => {
    const box = ((e.currentTarget as SVGGraphicsElement).ownerSVGElement ?? e.currentTarget).getBoundingClientRect();
    setTip({ c: name, x: e.clientX - box.left, y: e.clientY - box.top });
    onHover?.(name);
  };
  const leave = () => { setTip(null); onHover?.(null); };
  const events = (name: string | undefined, v: number) => (name && v > 0 ? {
    onMouseMove: (e: React.MouseEvent) => enter(name, e), onMouseLeave: leave,
    onClick: () => setSel(name === sel ? null : name),
  } : {});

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
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Carte ${zoom === 'monde' ? 'du monde' : 'de l’Europe'} de l’exposition par pays`}>
          {shown.map((p) => {
            const name = BY_ISO[p.id];
            const v = name ? byCountry.get(name)?.value ?? 0 : 0;
            const dim = lit && name !== lit && v > 0;
            return (
              <path key={p.key} d={p.d} {...events(name, v)} fill={fill(v)} stroke="rgb(var(--bg-card))" strokeWidth={0.6}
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
        {tip && byCountry.get(tip.c) && (
          <div className="num pointer-events-none absolute z-10 min-w-[150px] rounded-lg border border-line bg-bg-card px-3 py-2 text-xs leading-relaxed shadow-lg"
            style={{ left: tip.x + 14, top: tip.y + 14, transform: tip.x > 420 ? 'translateX(calc(-100% - 28px))' : undefined }}>
            <div className="text-[13px] font-semibold text-ink">{tip.c}</div>
            <div className="text-ink">{fr(share(tip.c) * 100, 1)}&nbsp;% · {eur0(byCountry.get(tip.c)!.value)}</div>
            <div className="text-ink-muted">{byCountry.get(tip.c)!.lines.size} ligne{byCountry.get(tip.c)!.lines.size > 1 ? 's' : ''} · clic pour les voir</div>
          </div>
        )}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-muted">
        <span className="flex items-center gap-1.5">
          0&nbsp;%
          <span className="h-2 w-28 rounded" style={{ background: 'linear-gradient(90deg, rgb(var(--brand) / 0.16), rgb(var(--brand)))' }} />
          {fr((max / total) * 100, 0)}&nbsp;%
        </span>
        {zoom === 'monde' && <span>Les petits pays sont agrandis en bulle.</span>}
      </div>
      <div className="num mt-2 min-h-[20px] text-[13px]">
        {detail && sel ? (
          <span className="text-ink"><strong className="font-semibold">{sel}</strong> : {fr(share(sel) * 100, 1)} % · {eur0(detail.value)} — via {[...detail.lines].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, v]) => `${n} (${eur0(v)})`).join(', ')}</span>
        ) : <span className="text-ink-muted">Clique un pays pour voir les lignes qui y investissent.</span>}
      </div>
      {contList.length > 0 && (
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
        <p className="num mt-2 text-xs text-ink-muted">Hors carte : {off.map(([c, v]) => `${c === UNKNOWN ? 'non renseigné' : c} ${fr((v.value / total) * 100, 1)} %`).join(' · ')}</p>
      )}
    </div>
  );
}
