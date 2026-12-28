---
paths:
  - "src/components/{Analysis,TickerSearch}.tsx"
  - "src/components/analysis/*"
  - "src/components/analysis/value/**"
  - "src/components/scores/**"
  - "src/components/portfolio/LineSheet.tsx"
  - "src/{glance,helpTexts,company,companyPoints,scores,watchlist,watchBadge,alertList,today,approach,valuation,valuationWords}.ts"
  - "src/{useCompany,useScores,useValuation,usePriceReads}.ts"
  - "server/{company,companyFacts,peers,scores,valuation,valuationSources,search}.ts"
  - "scores.json"
  - "tests/logic/{v30,v32,v34}.ts"
  - "tests/e2e/{chere,scores,leger}_ui.py"
---
# Mes titres et fiche d'un titre

Le graphique de la fiche a sa propre fiche : `graphique.md`. Projection et historique des dividendes : `investissements.md`.

- Mes titres (`analysis`, `components/Analysis.tsx`, `TitleCard`), avec « Analyser un titre » (`TitleTool`, recherches `noobtrack-analyses-recentes`), la watchlist et « Trouver une entreprise ».
- Fiche unique `analysis/LineSheetModal.tsx` (RiskSheet / DividendSheet = corps seuls), ouverte d'une ligne par `portfolio/LineSheet.tsx` (+ Acheter / Vendre). Largeur `max-w-[min(1480px,96vw)]`.
  Rien en double, rien de chargé en haut (demande d'Aubin), et le graphique entier dès l'ouverture : bandeau brun (nom, compte, PRU, ISIN, Acheter / Vendre ; `Modal` `sub`, `actions`, `tall`), puis une ligne
  `ScoreLine` (note et `shortVerdict`) + `SheetTabs`, chaque onglet portant son avis (`useGlance.ts`, `glance.ts`). ETF ou fonds : ni « Entreprise » ni « Prix », « Dividende » seulement s'il en verse ; sans onglet, l'avis passe dans `ChartAside`.
  Un seul avis par sujet : le prix = onglet « Prix » (`ValueSheet`), l'entreprise = `scoreVerdict` (sinon `companyVerdict`), aussi sur `TitleCard`. Un seul pour / contre : `ScoreCard` en haut d'« Entreprise » ;
  `CompanySheet scored` et `WhyPrice` ne donnent que des chiffres, sans pour ni contre. Devise du graphique = celle des bougies, pas `line.toEur`.
- `SheetNav` : flèches entre les fiches (`list` passé à `LineSheetModal` ; l'onglet reste, le contenu est remonté par `key`). `useTitleSheet` = fiche d'un titre non détenu. Aides « ? » : `analysis/Help.tsx` + `helpTexts.ts`.
- `RsiCard.tsx` (RSI 10 j). Onglet « Cours » : `SheetFacts` (depuis ton achat, risque, dernier gros mouvement) dans la colonne à droite du graphique si la fenêtre est assez haute (`useTallWindow`), sinon en carte au-dessus des concurrents ; dessous, RSI et concurrents côte à côte. `TechReading` si le gros mouvement a moins de 5 séances. MM200 semaines `sma200w`, `fetchCandles(…, '10y')` par paquets de 12.
- Watchlist `analysis/Watchlist.tsx` + `watchlist.ts` (clé `noobtrack-watchlist`), ouverture d'une fiche par l'événement `noobtrack-watch-open`. Pastille `analysis/WatchBadge.tsx` (`useSignals`) ;
  `badgeOf` (`watchBadge.ts`) ne signale pas un titre seulement proche d'un niveau. Alertes en un seul endroit : `alertList.ts`, `AlertsCard`.
- Concurrents suggérés : `/api/concurrents` (`server/peers.ts` : recommendationsbysymbol du titre et du ticker sans place, filtrés par industrie puis secteur via la recherche Yahoo), `Holding.peersAuto` ;
  watchlist : `PeerStore` (Peers ← RiskSheet ← LineSheetModal), `WatchItem.peers`.

## « À regarder aujourd'hui »
- `analysis/TodayList.tsx` + `today.ts` (`todayOf` : sorties de consolidation / triangle / drapeau, ETE et doubles confirmés, `watchSignals` ; `volumeSpike` = ≥ 2× la moyenne des 20 séances).
- Couleur = 5 dernières séances (constat, choix d'Aubin), `approach.ts` = ligne « Position » (à 3 % près).
- « Ce que vaut ce signe » (`proofOf` de `titleChart/backtest.ts`, `TodayItem.tests`), jamais pour un ETF (pas testé). Double lecture : `usePriceReads` + `secondReading`, ligne « Prix » sous le signe, rien pour un ETF.

## Onglet « Entreprise »
- `analysis/CompanySheet.tsx` + `CompanyDetails.tsx`, `SheetTabs` 'entreprise', ISIN via ordres/holding ou `WatchItem.isin`. Serveur `server/company.ts` (`/api/entreprise` { isin } : GLEIF `lei-records?filter[isin]=`
  → filings.xbrl.org `/api/entities/{lei}/filings` → xBRL-JSON), lecture `server/companyFacts.ts` (`parseReport`, `mergeReports` ; fin de période exclusive → veille).
  Dette : une ligne de total si elle existe, sinon ses morceaux additionnés (`PARTS` : Saint-Gobain, Vinci, Schneider) ; sans dette longue, rien d'affiché. Lecture changée → monter `READING` (`useCompany.ts`).
- Calculs `src/company.ts` (PER, perHistory, debtYears, piotroski, altman) + `companyPoints.ts`. Cache `noobtrack-entreprise` 30 j (`useCompany.ts`). Format vérifié sur Air Liquide ; ESEF ≈ 5 ans. PER : `afterSplits` (`epsFrom` = rapport d'où vient le bénéfice).
- `useCompany` : 2 lectures à la fois, sinon le navigateur (6 appels) retenait les cours du graphique.

## Onglet « Prix » (`SheetTabs` 'prix')
- `analysis/value/*` : `ValueSheet`, `ValueBand`, `ZoneCards`, `TrendChart`, `Gauges`, `WhyPrice`, `Simulator`, `useZones` = deux premiers soutiens du graphique (zones de la vidéo d'abord).
- Calculs `valuation.ts` (`marksOf` : médiane sur 10 ans, jour par jour, de cours ÷ chiffre par action × chiffre d'aujourd'hui ; repère compté avec ≥ 8 ans de chiffres ; banque = valeur comptable ; `positionOf` : 3 % de marge au bord,
  « Repères partagés » si le plus haut dépasse 2× le plus bas ; `worthOf`, `impliedGrowth`), textes `valuationWords.ts`, lecture et cache 7 j `useValuation.ts` (clé `noobtrack-valorisation`).
  `splitOf` / `most` : « plutôt chère / bon marché » seulement si la majorité des repères le dit.
- Serveur `/api/valorisation` (`server/valuation.ts` + `valuationSources.ts`) : Yahoo (4-5 ans), SEC, rapports européens et CompaniesMarketCap croisés, par action et en actions d'aujourd'hui ; ne jamais mettre leurs chiffres dans le dépôt.
  Yahoo y passe par `askYahoo`, puis query2. Une source qui manque → `partial` : pas de cache serveur, relu après 1 h ; un échec de réseau n'est jamais rendu comme « pas de taux » ou « pas de chiffres ».
- Sans réponse : derniers cours et dividendes gardés (`prix|SYMBOLE` de `keptCloses.ts`) avec leur jour, nouvel essai tout seul (`again.ts` : 5, 15, 30, 60 s, aussi `watchCandles` et `useCompany(isin, true)` dans la fiche), bouton « Réessayer » si rien n'est gardé.
- Onglet « Dividende » : seulement pour un titre détenu (`dividend={null}` dans la watchlist et « Analyser un titre »).
- La valorisation informe : elle ne crée, ne bloque et ne note jamais un signal (backtest MTTRADING : un PER bas n'est pas une raison d'acheter).
- Départ prudent du simulateur : `startPlan` (croissance passée, 8 % par an au plus ; `soldAt` = PER de revente jamais au-dessus du PER payé ni du PER habituel, 30 au plus), aussi pour chaque zone tant que l'utilisateur n'a rien réglé (`own`).
  Raison : sur 100 grandes entreprises, celles dont le bénéfice avait monté de 12 à 20 % par an pendant 5 ans ont ensuite fait 5 à 9 % ; ces calculs ne prédisent presque pas le rendement réel.
  Tests : `tests/logic/v30.ts`, `tests/e2e/chere_ui.py`.

## Notes des entreprises
- `scores.json` (racine, ne jamais le lire en entier), lu sur GitHub `main` par `/api/scores` (`server/scores.ts`) : pousser ce seul fichier met l'appli à jour. Seulement nos notes, nos phrases et les liens des sources : jamais les chiffres
  de Yahoo ou de CompaniesMarketCap. Lecture et recherche `scores.ts`, `useScores.ts` (1 h).
- `scores/CompanyFinder` (onglet « Trouver une entreprise »), `scores/ScoreCard`. « L’analyse » = 5 parties écrites à la main par la tâche du soir pour quelques entreprises (`Analysis`, dernière colonne).
  Pas de « pépites » dans l’appli : test trop faible, choix d'Aubin.
- `fetchPricesBatch({ exact: true })` = symbole Yahoo pris tel quel (« EL » = Estée Lauder, pas EssilorLuxottica). Tests : `tests/logic/v34.ts`, `tests/e2e/scores_ui.py`.
- `RsiCard` (demande d'Aubin) : titre « RSI », jours tapés au clavier dans une case (2 à 100, ni boutons ni pastilles : choix d'Aubin, `noobtrack-rsi-jours`, commun à tous les titres), courbe rouge au-dessus de 70 et verte sous 30. Signaux et pastilles : toujours `rsi10`.
