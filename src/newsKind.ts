/**
 * What a headline is about, from its words: free and local, no AI. The first rule that matches wins,
 * the most precise first.
 */
export interface NewsLike { title: string; publisher: string; link: string; time: string }
const RULES: { label: string; re: RegExp }[] = [
  { label: 'offre de rachat', re: /\b(opa|ope|offre publique|offre de rachat|offre d'achat)\b/ },
  { label: 'prévisions abaissées', re: /(avertissement|abaisse ses (objectifs|previsions|perspectives)|revoit a la baisse|objectifs? abaisses?|previsions? abaissees?|lowers (guidance|outlook)|cuts (guidance|outlook)|profit warning)/ },
  { label: 'prévisions relevées', re: /(releve ses (objectifs|previsions|perspectives)|revoit a la hausse|objectifs? releves?|previsions? relevees?|raises (guidance|outlook))/ },
  { label: 'objectif de cours abaissé', re: /((objectif de cours|price target|cible)[^.]*\b(abaiss|redui|baiss|cut|lower))|((abaiss|redui|baiss|cut|lower)\w*\s+(son |l'|its |the )?(objectif|price target|cible))/ },
  { label: 'objectif de cours relevé', re: /((objectif de cours|price target|cible)[^.]*\b(releve|rehauss|augment|raise|hike))|((releve|rehauss|augment|raise|hike)\w*\s+(son |l'|its |the )?(objectif|price target|cible))/ },
  { label: 'analyste plus prudent', re: /(degrad|abaisse a (conserver|neutre|vendre|alleger)|a vendre|alleger|downgrade|sous-pondérer|sous-ponderer)/ },
  { label: 'analyste plus positif', re: /(releve a l'achat|passe a l'achat|reco(mmandation)? a l'achat|surperformer|surponderer|upgrade|releve a (acheter|surperformance))/ },
  { label: 'rachat ou cession', re: /(rachat|rachete|acquisition|acquiert|acquerir|prise de participation|participation|cession|cede |cede$|vend sa|vente de|fusion|rapprochement|acquire|stake|merger|takeover)/ },
  { label: 'résultats', re: /(resultats?|chiffre d'affaires|benefice|ventes (du|au) (premier|deuxieme|troisieme|quatrieme|t[1-4])|trimestre|semestre|earnings|revenue|quarterly)/ },
  { label: 'justice ou enquête', re: /(proces|enquete|amende|plainte|justice|tribunal|condamn|sanction|lawsuit|probe|investigation)/ },
  { label: 'dividende', re: /dividende|dividend/ },
  { label: 'contrat ou commande', re: /(contrat|commande|remporte|carnet de commandes|contract|order)/ },
  { label: 'direction', re: /(pdg|directeur general|dirigeant|demission|nomination|succession|ceo)/ },
];

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'");
export const kindOf = (title: string): string | null => RULES.find((r) => r.re.test(norm(title)))?.label ?? null;

/**
 * The news of the day for a line: articles after the cut-off, the most frequent type first,
 * then the most recent article of that type.
 */
export function newsOfDay(news: NewsLike[], cutoff: string): { kind: string | null; count: number; main: NewsLike | null; list: NewsLike[] } {
  const list = news.filter((n) => n.time >= cutoff).sort((a, b) => b.time.localeCompare(a.time));
  const byKind = new Map<string, NewsLike[]>();
  for (const n of list) { const k = kindOf(n.title); if (k) byKind.set(k, [...(byKind.get(k) ?? []), n]); }
  const best = [...byKind.entries()].sort((a, b) => b[1].length - a[1].length)[0];
  if (best) return { kind: best[0], count: best[1].length, main: best[1][0], list };
  return { kind: null, count: list.length, main: list[0] ?? null, list };
}
