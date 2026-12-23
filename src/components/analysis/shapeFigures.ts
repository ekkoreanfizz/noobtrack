import type { Candle } from '@/priceStats';
import type { Level } from '@/chartPatterns';
import { compression, consolidation, cupHandle, flag, headShoulders, triangle } from '@/chartShapes';
import { divergence, gaps, pullBack } from '@/chartSignals';
import type { Figure } from '@/components/analysis/chartFigures';
import { fr } from '@/format';
import { dayLabel } from '@/components/analysis/fmt';

const COL = { shape: 'rgb(var(--accent-amber))', range: 'rgb(var(--accent-teal))', signal: 'rgb(var(--accent-violet))' };
const p2 = (x: number) => fr(x, 2);
const pct = (x: number) => `${fr(Math.abs(x), 0)}\u00a0%`;

/**
 * Triangles and wedges, head and shoulders, flags, cup with handle, consolidation and compression (group
 * « figures » or « consolidation »), and the signals: RSI divergence, pull-back, gaps (group « signaux »).
 */
export function buildShapeFigures(pts: Candle[], daily: Candle[] | null, unit: string, zones: Level[]): Figure[] {
  const out: Figure[] = [];
  const n = pts.length, last = pts[n - 1], step = n > 1 ? (Date.parse(last.date) - Date.parse(pts[0].date)) / 864e5 / (n - 1) : 1;
  const unitDays = step > 20 ? 30 : step > 4 ? 7 : 1, weekly = unitDays > 1;
  const when = (iso: string) => (weekly ? new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' }) : dayLabel(iso, true));
  const pointWord = unitDays === 30 ? 'mois' : unitDays === 7 ? 'semaines' : 'séances';

  const tri = triangle(pts);
  if (tri) {
    const wedge = tri.kind.startsWith('biseau');
    const name = wedge ? `Biseau ${tri.kind.slice(7)}` : `Triangle ${tri.kind}`;
    const lean = tri.kind === 'ascendant' || tri.kind === 'biseau descendant' ? 'souvent suivi d’une sortie par le haut' : tri.kind === 'descendant' || tri.kind === 'biseau montant' ? 'souvent suivi d’une sortie par le bas' : 'la sortie peut se faire d’un côté comme de l’autre';
    out.push({
      id: 'triangle', group: 'figures', color: COL.shape, chip: `${name}${tri.out ? ` : sorti par le ${tri.out}` : ''}`, title: `${name} depuis ${when(tri.from)}`,
      state: tri.out ? `sortie par le ${tri.out}` : 'en formation',
      draw: { segs: [{ x1: tri.from, y1: tri.hiAt(tri.from), x2: tri.to, y2: tri.hiAt(tri.to) }, { x1: tri.from, y1: tri.loAt(tri.from), x2: tri.to, y2: tri.loAt(tri.to) }] },
      body: `${wedge ? 'Les sommets et les creux vont dans le même sens mais se rapprochent' : 'Les sommets et les creux se rapprochent'} : le cours se resserre entre ${p2(tri.loAt(tri.to))} et ${p2(tri.hiAt(tri.to))}${unit}. C’est ${lean}.${tri.out ? ` Le cours vient de sortir par le ${tri.out} : ${tri.out === 'haut' ? 'signe de force' : 'signe de faiblesse'}.` : ' La sortie (une clôture hors des deux lignes) dira dans quel sens.'}`,
      rule: 'Droites passant au mieux par les 2 ou 3 derniers sommets et creux du dernier tiers de la période ; écart d’aujourd’hui au plus 70 % de celui du début.',
    });
  }
  for (const h of headShoulders(pts)) {
    const name = h.inverse ? 'Épaule-tête-épaule inversée' : 'Épaule-tête-épaule';
    out.push({
      id: h.inverse ? 'ete-inv' : 'ete', group: 'figures', color: COL.shape, chip: `${name} ${h.confirmed ? 'confirmée' : 'en formation'}`, title: `${name} ${h.confirmed ? 'confirmée' : 'en formation'}`,
      state: h.confirmed ? 'confirmée' : 'à surveiller', draw: { hline: h.neck, dots: [h.left, h.head, h.right] },
      body: `Trois ${h.inverse ? 'creux' : 'sommets'} : ${when(h.left.date)} (${p2(h.left.close)}), le plus ${h.inverse ? 'bas' : 'haut'} ${when(h.head.date)} (${p2(h.head.close)}) puis ${when(h.right.date)} (${p2(h.right.close)}${unit}). La « ligne de cou » est vers ${p2(h.neck)}${unit}. ${h.confirmed ? `Le cours l’a ${h.inverse ? 'franchie par le haut : souvent le signe d’un retournement à la hausse' : 'cassée par le bas : souvent le signe d’un retournement à la baisse'}.` : `S’il ${h.inverse ? 'la franchit par le haut, c’est souvent le signe d’un retournement à la hausse' : 'la casse par le bas, c’est souvent le signe d’un retournement à la baisse'}.`}`,
      rule: `Trois derniers ${h.inverse ? 'creux' : 'sommets'} de la période, celui du milieu au moins 3 % plus ${h.inverse ? 'bas' : 'haut'}, les deux autres à moins de 5 % l’un de l’autre.`,
    });
  }
  const c = cupHandle(pts);
  if (c) {
    const name = c.inverse ? 'Tasse inversée avec anse' : 'Tasse avec anse';
    const segs = [{ x1: c.left.date, y1: c.rim, x2: c.right.date, y2: c.rim }];
    out.push({
      id: 'tasse', group: 'figures', color: COL.shape, chip: `${name}${c.out ? ' : sortie' : ''}`, title: `${name} depuis ${when(c.left.date)}`,
      state: c.out ? (c.inverse ? 'cassée par le bas' : 'franchie par le haut') : 'anse en cours', draw: { segs, dots: [c.left, c.bottom, c.right, ...(c.handle ? [c.handle] : [])] },
      body: `Le cours a ${c.inverse ? 'monté en arrondi' : 'baissé en arrondi'} de ${pct(c.depthPct)} puis est revenu à son niveau de départ (${p2(c.rim)}${unit}) : c’est la tasse. Le petit ${c.inverse ? 'rebond' : 'repli'} qui suit est l’anse. ${c.out ? `Le cours a ${c.inverse ? 'cassé ce niveau par le bas : souvent le signe d’une suite à la baisse' : 'dépassé ce niveau : souvent le signe d’une suite à la hausse'}.` : `${c.inverse ? 'Passer sous' : 'Dépasser'} ${p2(c.rim)}${unit} confirmerait la figure.`}`,
      rule: `Deux bords à moins de 5 % l’un de l’autre, un fond arrondi de 15 à 50 % au milieu, puis une anse plus courte que la moitié de la tasse et moins profonde que le tiers de celle-ci.`,
    });
  }
  const f = flag(pts);
  if (f) {
    out.push({
      id: 'drapeau', group: 'figures', color: COL.shape, chip: `Drapeau ${f.up ? 'haussier' : 'baissier'}${f.out ? ' : sortie' : ''}`, title: `Drapeau ${f.up ? 'haussier' : 'baissier'}`,
      state: f.out ? 'sortie' : 'pause en cours', draw: { box: { x1: f.from, x2: f.to, y1: f.lo, y2: f.hi }, segs: [{ x1: f.poleFrom.date, y1: f.poleFrom.close, x2: f.poleTo.date, y2: f.poleTo.close }] },
      body: `Le cours a ${f.up ? 'monté' : 'baissé'} vite (${f.polePct >= 0 ? '+' : '−'}${pct(f.polePct)} jusqu’${weekly ? 'en' : 'au'} ${when(f.poleTo.date)} : le « mât »), puis fait une courte pause entre ${p2(f.lo)} et ${p2(f.hi)}${unit} sans reprendre la moitié du mouvement. Souvent, le mouvement repart dans le même sens à la sortie de la pause.${f.out ? ` Le cours en sort ${f.up ? 'par le haut' : 'par le bas'}.` : ''}`,
      rule: `Mouvement presque en ligne droite d’au moins 10 % en 3 à 15 ${pointWord}, puis 5 à 25 ${pointWord} de pause dans une bande étroite qui rend moins de la moitié du mouvement.`,
    });
  }
  const r = consolidation(pts, unitDays);
  if (r) {
    out.push({
      id: 'consolidation', group: 'consolidation', color: COL.range, chip: `Consolidation ${p2(r.lo)}–${p2(r.hi)}${r.out ? ` : sortie par le ${r.out}` : ''}`, title: `Zone de consolidation de ${p2(r.lo)} à ${p2(r.hi)}${unit}`,
      state: r.out ? `sortie par le ${r.out}` : `${r.sessions} ${pointWord}`, draw: { box: { x1: r.from, x2: r.to, y1: r.lo, y2: r.hi } },
      body: `Depuis ${when(r.from)}, le cours fait du surplace dans une bande de ${pct((r.hi / r.lo - 1) * 100)} : acheteurs et vendeurs s’équilibrent.${r.out ? ` Il vient d’en sortir par le ${r.out} : ${r.out === 'haut' ? 'les acheteurs prennent la main' : 'les vendeurs prennent la main'}.` : ' La sortie de la bande donne souvent le sens du mouvement suivant.'}`,
      rule: `La plus longue suite récente d’au moins ${unitDays === 1 ? 25 : 15} ${pointWord} dans une bande de ${unitDays >= 28 ? 12 : unitDays >= 7 ? 8 : 6}\u00a0% au plus.`,
    });
  }
  const z = daily ? compression(daily) : null;
  if (z) {
    out.push({
      id: 'compression', group: 'consolidation', color: COL.range, chip: 'Compression', title: 'Compression : le cours bouge peu', state: `${fr(1 / z.ratio, 1)} fois moins que d’habitude`,
      body: `Sur les 20 dernières séances, le cours bouge ${fr(1 / z.ratio, 1)} fois moins que d’habitude sur l’année. Ce calme précède souvent un mouvement plus fort, dans un sens ou dans l’autre.`,
      rule: 'Écart-type des variations des 20 dernières séances comparé au niveau habituel (médiane de l’année) ; signalé sous 0,6 fois.',
    });
  }
  const d = daily ? divergence(daily) : null;
  if (d) {
    out.push({
      id: 'divergence', group: 'signaux', color: COL.signal, chip: `Divergence RSI ${d.bearish ? 'baissière' : 'haussière'}`, title: `Divergence ${d.bearish ? 'baissière' : 'haussière'} entre le cours et le RSI`,
      state: `RSI ${fr(d.rsi1, 0)} → ${fr(d.rsi2, 0)}`, draw: weekly ? undefined : { segs: [{ x1: d.p1.date, y1: d.p1.close, x2: d.p2.date, y2: d.p2.close }], dots: [d.p1, d.p2] },
      body: `Le cours a fait un ${d.bearish ? 'sommet plus haut' : 'creux plus bas'} (${dayLabel(d.p1.date, true)} puis ${dayLabel(d.p2.date, true)}), mais le RSI 10 jours ${d.bearish ? 'un sommet plus bas' : 'un creux plus haut'} (${fr(d.rsi1, 0)} puis ${fr(d.rsi2, 0)}) : ${d.bearish ? 'la hausse s’essouffle' : 'la baisse perd de sa force'}.`,
      rule: 'Deux derniers sommets (ou creux) des 120 dernières séances, le plus récent dans les 30 dernières ; écart d’au moins 3 points sur le RSI 10 jours.',
    });
  }
  const pb = pullBack(pts, zones);
  if (pb) {
    out.push({
      id: 'pullback', group: 'signaux', color: COL.signal, chip: `Pull-back sur ${p2(pb.level)}`, title: `Pull-back sur l’ancienne ${pb.up ? 'résistance' : 'zone de support'}`,
      state: 'en cours', draw: { hline: pb.level },
      body: `Le cours a ${pb.up ? 'franchi' : 'cassé'} la zone vers ${p2(pb.level)}${unit} (${when(pb.breakDate)}) et revient la tester par ${pb.up ? 'au-dessus' : 'en dessous'}. ${pb.up ? 'Si elle tient, l’ancienne résistance devient un support' : 'Si elle tient, l’ancien support devient une résistance'}.`,
      rule: 'Clôture au-delà d’une zone dans les 30 derniers points, au moins 4 % plus loin, puis retour à moins de 2 % de cette zone sans repasser de l’autre côté.',
    });
  }
  const g = !weekly && daily ? gaps(pts) : [];
  if (g.length) {
    out.push({
      id: 'gaps', group: 'signaux', color: COL.signal, chip: `${g.length} gap${g.length > 1 ? 's' : ''} non comblé${g.length > 1 ? 's' : ''}`, title: 'Trous (gaps) non comblés', state: `${g.length} sur l’année`,
      draw: { boxes: g.map((x) => ({ x1: x.date, y1: x.lo, y2: x.hi })) },
      body: `Des séances où le cours a sauté d’un coup, sans aucun échange entre deux niveaux : ${g.map((x) => `${dayLabel(x.date, true)} (${x.up ? 'vers le haut' : 'vers le bas'}, ${p2(x.lo)}–${p2(x.hi)}${unit})`).join(', ')}. Le cours revient souvent « combler » ces trous plus tard.`,
      rule: 'Plus bas d’une séance au-dessus du plus haut de la veille (ou l’inverse), d’au moins 1 %, jamais retouché depuis ; les 3 plus récents de l’année.',
    });
  }
  return out;
}
