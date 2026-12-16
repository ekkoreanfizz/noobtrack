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

/** The type of news inside a sentence, with its "de" ("le jour où la presse parle d’un rachat…"). */
export const KIND_PHRASE: Record<string, string> = {
  'offre de rachat': 'd’une offre de rachat',
  'prévisions abaissées': 'de prévisions revues à la baisse',
  'prévisions relevées': 'de prévisions revues à la hausse',
  'objectif de cours abaissé': 'd’un objectif de cours abaissé par un analyste',
  'objectif de cours relevé': 'd’un objectif de cours relevé par un analyste',
  'analyste plus prudent': 'd’un analyste devenu plus prudent',
  'analyste plus positif': 'd’un analyste devenu plus positif',
  'rachat ou cession': 'd’un rachat ou d’une cession',
  'résultats': 'de ses résultats',
  'justice ou enquête': 'd’une affaire de justice ou d’une enquête',
  'dividende': 'de son dividende',
  'contrat ou commande': 'd’un contrat ou d’une commande',
  'direction': 'd’un changement à la direction',
};

/** Types of news of the day, the most frequent first, with the outlets that speak of them. */
export function kindsOfDay(list: NewsLike[]): { kind: string; outlets: string[] }[] {
  const m = new Map<string, Set<string>>();
  for (const n of list) { const k = kindOf(n.title); if (k) m.set(k, (m.get(k) ?? new Set()).add(n.publisher)); }
  return [...m.entries()].sort((a, b) => b[1].size - a[1].size).map(([kind, o]) => ({ kind, outlets: [...o] }));
}

/** What a headline about a whole market (an index) speaks of: the macro themes, the most precise first. */
const MARKET_RULES: { label: string; re: RegExp }[] = [
  { label: 'les droits de douane', re: /(droits? de douane|tarifs? douaniers?|guerre commerciale|protectionn|tariff)/ },
  { label: 'l’inflation', re: /(inflation|prix a la consommation|\bcpi\b|\bpce\b|deflation)/ },
  { label: 'les taux d’intérêt et les banques centrales', re: /(\btaux\b|\bbce\b|\bfed\b|reserve federale|banque centrale|obligataire|rendements? (des |obligataires|a 10 ans)|powell|lagarde|rate (cut|hike)|treasury|yields?)/ },
  { label: 'les chiffres de l’emploi', re: /(emploi|chomage|payrolls|jobs report)/ },
  { label: 'le pétrole', re: /(petrole|brent|\bwti\b|opep|\bopec\b|\boil\b)/ },
  { label: 'la politique et le budget', re: /(election|gouvernement|premier ministre|motion de censure|dissolution|budget|dette (publique|francaise|americaine)|shutdown|matignon|elysee)/ },
  { label: 'les tensions dans le monde', re: /(guerre|conflit|ukraine|russie|israel|iran|gaza|taiwan|geopoliti|sanctions|missile)/ },
  { label: 'les valeurs technologiques et l’IA', re: /(intelligence artificielle|\bia\b|\bai\b|nvidia|semi-?conducteurs?|puces|\btech\b|technologiques?|microsoft|apple|alphabet|meta\b)/ },
  { label: 'les résultats des entreprises', re: /(resultats|saison des publications|publications trimestrielles|earnings)/ },
  { label: 'la croissance économique', re: /(recession|croissance|\bpib\b|ralentissement|\bgdp\b|activite economique|\bpmi\b)/ },
];
export const marketKindOf = (title: string): string | null => MARKET_RULES.find((r) => r.re.test(norm(title)))?.label ?? null;

/** Themes of the day's articles on a market, the most frequent first. */
export function marketKindsOfDay(list: NewsLike[]): { kind: string; count: number }[] {
  const m = new Map<string, number>();
  for (const n of list) { const k = marketKindOf(n.title); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([kind, count]) => ({ kind, count }));
}
