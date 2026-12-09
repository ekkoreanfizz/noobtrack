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
const projection = geoNaturalEarth1().fitSize([W, H], { type: 'FeatureCollection', features: shapes });
const pathOf = geoPath(projection);
// Some territories (Kosovo, Somaliland…) have no ISO code: keyed by position.
const PATHS = shapes.map((f, i) => ({ key: `${f.id ?? 'x'}-${i}`, id: String(f.id ?? ''), d: pathOf(f) ?? '' }));

/** Where the money is invested, country by country: the darker, the bigger the share. Click a country for its lines. */
export default function ExposureMap({ positions, holdings }: { positions: ComputedPosition[]; holdings: Holding[] }) {
  const [sel, setSel] = useState<string | null>(null);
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
  const off = [...byCountry].filter(([c, v]) => !ISO[c] && v.value > 0.005).sort((a, b) => b[1].value - a[1].value);
  const detail = sel ? byCountry.get(sel) : undefined;

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Carte du monde de l’exposition par pays">
        {PATHS.map((p) => {
          const name = BY_ISO[p.id];
          const v = name ? byCountry.get(name)?.value ?? 0 : 0;
          const a = v > 0 ? 0.18 + 0.82 * Math.sqrt(v / max) : 0;
          return (
            <path key={p.key} d={p.d} onClick={() => name && v > 0 && setSel(name === sel ? null : name)}
              fill={v > 0 ? `rgb(var(--brand) / ${a.toFixed(2)})` : 'rgb(var(--line))'} stroke="rgb(var(--bg-card))" strokeWidth={0.6}
              className={v > 0 ? 'cursor-pointer hover:opacity-80' : ''} style={sel === name ? { stroke: 'rgb(var(--ink))', strokeWidth: 1.2 } : undefined}>
              {name && v > 0 && <title>{`${name} : ${fr(share(name) * 100, 1)} %`}</title>}
            </path>
          );
        })}
      </svg>
      <div className="num mt-1 min-h-[20px] text-[13px]">
        {detail && sel ? (
          <span className="text-ink"><strong className="font-semibold">{sel}</strong> : {fr(share(sel) * 100, 1)} % · {eur0(detail.value)} — via {[...detail.lines].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, v]) => `${n} (${eur0(v)})`).join(', ')}</span>
        ) : <span className="text-ink-muted">Clique un pays pour voir les lignes qui y investissent.</span>}
      </div>
      {off.length > 0 && (
        <p className="num mt-1 text-xs text-ink-muted">Hors carte : {off.map(([c, v]) => `${c === UNKNOWN ? 'non renseigné' : c} ${fr((v.value / total) * 100, 1)} %`).join(' · ')}</p>
      )}
    </div>
  );
}
