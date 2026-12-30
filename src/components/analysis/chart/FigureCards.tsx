import { useEffect, useState, type ReactNode } from 'react';
import { fetchCandles, type Candle } from '@/priceStats';
import { SHARES, beatsChance, testName, testTitle, verdict, type TitleTest } from '@/titleChart/backtest';
import { outcome, PATTERNS } from '@/titleChart/candles';
import { drawingOf } from '@/titleChart/paintDrawn';
import type { TitleEngine } from '@/titleChart/engine';
import { day, nf } from '@/titleChart/text';

const kept = new Map<string, TitleTest | null>();
/** The backtest of this title, worked out once when the figures are first opened. */
function useTest(symbol: string, daily: Candle[]): TitleTest | null | undefined {
  const [test, setTest] = useState(kept.get(symbol));
  useEffect(() => {
    if (kept.has(symbol)) return setTest(kept.get(symbol));
    let live = true; setTest(undefined);
    fetchCandles([symbol], undefined, 'jours').then((r) => { const x = r[symbol]; return x && 'points' in x && x.points.length > daily.length ? x.points : daily; }).catch(() => daily)
      .then((pts) => testTitle(pts, () => live)).then((t) => { if (!live) return; kept.set(symbol, t); setTest(t); });
    return () => { live = false; };
  }, [symbol, daily]);
  return test;
}

/** The figures of the moment, what each one says, and how often it was right on this very title. */
export default function FigureCards({ e, daily }: { e: TitleEngine; daily: Candle[] }) {
  const test = useTest(e.d.symbol, daily), { rows, unit, d } = e;
  const proof = (name: string | null): ReactNode => {
    if (!name) return null;
    if (test === undefined) return <>Test sur ce titre en cours…</>;
    if (!test) return <>Pas assez de cours pour la tester sur ce titre.</>;
    const b = test.by[name];
    if (!b) return <>Jamais vue confirmée sur ce titre depuis {test.since}.</>;
    const pct = Math.round((b.right / b.cases) * 100);
    return (
      <><b className="font-medium text-ink" title="Une fois la figure confirmée, le cours est allé dans le sens attendu 20 séances plus tard">Sur ce titre : {b.right} fois sur {b.cases}</b>
        {b.cases >= 20 && <span className="relative h-2 w-[86px] shrink-0 rounded-full bg-bg-hover" title="Trait noir : le hasard"><i className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: e.c.f }} /><u className="absolute -inset-y-[3px] w-0.5 bg-ink" style={{ left: `${b.chance}%` }} /></span>}
        <span>{b.cases >= 20 && `${pct}\u00a0%, contre ${b.chance}\u00a0% au hasard : `}{verdict(b.cases, b.z)}{unit !== 'j' && ' (testé en 1J)'}</span></>
    );
  };
  const card = (key: string, title: string, state: string, body: string, rule: string, name: string | null) => {
    const p = proof(name);
    return (
      <article key={key} className="flex-[1_1_330px] rounded-[10px] border border-line px-3.5 py-2.5 text-[13px]">
        <h4 className="flex justify-between gap-2.5 text-[14px] font-medium text-ink">{title}<span className="text-[12.5px] font-normal text-ink-muted">{state}</span></h4>
        <p className="mt-1 text-ink">{body}</p>
        <details className="mt-1"><summary className="cursor-pointer text-[12.5px] text-ink-muted underline underline-offset-2 hover:text-ink">Comment c’est repéré</summary><p className="mt-1 text-[12.5px] text-ink-muted">{rule}</p></details>
        {p && <div className="num mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-[12.5px] text-ink-muted">{p}</div>}
      </article>
    );
  };
  const signCard = (x: (typeof e.recentSigns)[number]) => {
    const r = rows[x.i], p = PATTERNS[x.kind], up = p.dir > 0, level = `${up ? `au-dessus de ${nf(r[2])}` : `sous ${nf(r[3])}`}${d.eu}`;
    return card(`b${x.i}`, p.name, whenOf(x.i), `${p.body} ${outcome(rows, x) === 'confirmé' ? `Confirmé : le cours a ensuite clôturé ${level}.` : `À confirmer par une clôture ${level}.`}`, `${p.rule} Gardé seulement après un mouvement net sur 5 bougies, au plus bas ou au plus haut des 10 dernières.`, p.name);
  };
  const whenOf = (i: number) => { const r = rows[i]; return unit === 'h' ? `${day(r[0])} à ${r[0].slice(11, 13)} h` : unit === 'm' ? day(r[0], { month: 'long', year: 'numeric' }) : unit === 's' ? `semaine finie le ${day(r[0])}` : day(r[0]); };
  const good = e.figures.filter((f) => /^w\d/.test(f.id) || beatsChance(testName(f))), goodSigns = e.recentSigns.filter((x) => beatsChance(PATTERNS[x.kind].name));
  const rest = [
    ...e.figures.filter((f) => !good.includes(f)).map((f) => ({ id: f.id, label: f.chip.split(' : ')[0], state: f.state, body: f.body, rule: f.rule, name: testName(f), drawn: !!drawingOf(f) })),
    ...e.recentSigns.filter((x) => !goodSigns.includes(x)).map((x) => ({ id: `b${x.i}`, label: PATTERNS[x.kind].name, state: whenOf(x.i), body: PATTERNS[x.kind].body, rule: PATTERNS[x.kind].rule, name: PATTERNS[x.kind].name, drawn: true })),
  ];
  const line = (f: (typeof rest)[number]) => {
    const all = f.name ? SHARES[f.name] : null, on = e.picked === f.id;
    return (
      <li key={f.id} className="border-t border-line">
        <button type="button" aria-expanded={on} onClick={() => e.pick(f.id)} title={on ? 'Refermer' : f.drawn ? 'Voir la figure sur le graphique' : 'Lire l’explication'} className="num grid w-full grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,2fr)_auto] items-center gap-3 px-1 py-2 text-left text-[13px] hover:bg-bg-hover">
          <span className="font-medium text-ink">{f.label}</span><span className="text-ink-muted">{f.state}</span>
          <span className="text-ink-muted">{all ? `annonce une ${all[0] > 0 ? 'hausse' : 'baisse'} : juste ${all[2]} fois sur 100, contre ${all[3]} au hasard` : 'jamais testé'}</span>
          <span className="text-[12.5px] font-medium text-brand">{on ? 'Refermer' : f.drawn ? 'Voir' : 'Lire'}</span>
        </button>
        {on && <div className="max-w-[95ch] px-1 pb-3 pt-1 text-[13px] text-ink"><p>{f.body}</p><p className="mt-1 text-[12.5px] text-ink-muted">Comment c’est repéré : {f.rule}</p></div>}
      </li>
    );
  };
  return (
    <section aria-label="Signaux du graphique" className="mt-3 flex flex-wrap gap-2.5">
      {!good.length && !goodSigns.length && <p className="w-full rounded-[10px] border border-line px-3.5 py-2.5 text-[13px] text-ink">Aucun signal qui ait fait ses preuves en ce moment.</p>}
      {good.map((f) => card(f.id, f.chip.split(' : ')[0], f.state, f.body, f.rule, testName(f)))}
      {goodSigns.map(signCard)}
      {rest.length > 0 && (
        <div className="w-full rounded-[10px] border border-line px-3.5 pb-1 pt-2.5">
          <h4 className="pb-2 text-[14px] font-medium text-ink">Figures vues, sans valeur prouvée <span className="num font-normal text-ink-muted">{rest.length}</span></h4>
          <ul>{rest.map(line)}</ul>
        </div>
      )}
      {test && <Table test={test} />}
      <p className="w-full text-[12px] text-ink-muted">Testé sur 57 grandes actions françaises et 10 ans : le cours est-il allé dans le sens annoncé 20 séances après la figure confirmée ? Ni avis, ni conseil.</p>
    </section>
  );
}

function Table({ test }: { test: TitleTest }) {
  const lines = Object.entries(SHARES).map(([name, all]) => ({ name, all, b: test.by[name] })).sort((a, b) => (b.b?.cases ?? 0) - (a.b?.cases ?? 0)), pct = '\u00a0%';
  return (
    <details className="w-full rounded-[10px] border border-line px-3.5 py-2.5 text-[13px]">
      <summary className="cursor-pointer font-medium text-ink">Voir le backtest de toutes les figures sur ce titre</summary>
      <p className="mt-2 max-w-[95ch] text-ink-muted">Testé sur ce titre depuis {test.since}, en bougies 1 jour, en ne regardant que ce qui était connu le jour même. Réussite : le cours est allé dans le sens attendu 20 séances plus tard. Hasard : la même chose en partant de n’importe quel jour. Sous 20 cas, on ne peut rien conclure. L’avant-dernière colonne compare avec 57 grandes actions françaises sur 10 ans (testées en décembre 2026). Frais non comptés.</p>
      <div className="mt-2 overflow-x-auto"><table className="num w-full text-[12.5px] [&_td]:whitespace-nowrap [&_td]:border-b [&_td]:border-line [&_td]:px-2.5 [&_td]:py-1 [&_th]:px-2.5 [&_th]:py-1 [&_th]:text-left [&_th]:font-medium [&_th]:text-ink-muted">
        <thead><tr>{['Figure', 'Sens attendu', 'Cas', 'Réussite', 'Hasard', '57 actions', 'Verdict sur ce titre'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{lines.map(({ name, all, b }) => <tr key={name}><td>{name}</td><td>{all[0] > 0 ? 'hausse' : 'baisse'}</td><td>{b?.cases ?? 0}</td><td>{b ? Math.round((b.right / b.cases) * 100) + pct : '–'}</td><td>{b ? b.chance + pct : '–'}</td><td>{all[2]}{pct} (hasard {all[3]}{pct})</td><td>{b ? verdict(b.cases, b.z) : 'jamais vue'}</td></tr>)}</tbody>
      </table></div>
    </details>
  );
}
