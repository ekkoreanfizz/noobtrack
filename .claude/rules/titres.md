---
paths:
  - "src/components/{Analysis,TickerSearch}.tsx"
  - "src/components/analysis/*"
  - "src/components/analysis/value/**"
  - "src/components/scores/**"
  - "src/components/portfolio/LineSheet.tsx"
  - "src/{glance,helpTexts,company,companyPoints,scores,watchlist,watchBadge,alertList,today,approach,valuation,valuationWords,balance}.ts"
  - "src/{useCompany,useScores,useValuation,usePriceReads,useBalance}.ts"
  - "server/{company,companyFacts,peers,scores,valuation,valuationSources,search,balance,balanceSources}.ts"
  - "scores.json"
  - "bilans.json"
  - "scripts/bilans.ts"
  - "tests/logic/{v30,v32,v34,v52}.ts"
  - "tests/e2e/{chere,scores,leger,bilan}_ui.py"
---
# Mes titres et fiche d'un titre

Le graphique de la fiche a sa propre fiche : `graphique.md`. Projection et historique des dividendes : `investissements.md`.

- Mes titres (`analysis`, `components/Analysis.tsx`, `TitleCard`), la watchlist et « Entreprises notées ». La recherche (`TitleTool`, recherches `noobtrack-analyses-recentes`) est seulement dans « Entreprises notées », jamais dans Mes titres, la watchlist ni la colonne (choix d'Aubin, 02/01/2027) ; la watchlist garde « + Suivre un titre ».
- Explications de la page dans des « ? », pas en petites lignes ; carte d'un ETF : « · ETF » dans le sous-titre, ni Entreprise ni Dividende vides (choix d'Aubin, 30/12/2026).
- Fiche unique `analysis/LineSheetModal.tsx` (RiskSheet / DividendSheet = corps seuls), ouverte d'une ligne par `portfolio/LineSheet.tsx` (+ Acheter / Vendre). Largeur `max-w-[min(1480px,96vw)]`.
  Rien en double, rien de chargé en haut (demande d'Aubin), et le graphique entier dès l'ouverture : bandeau brun (nom, compte, PRU, ISIN, Acheter / Vendre ; `Modal` `sub`, `actions`, `tall`), puis une ligne
  `ScoreLine` (note et `shortVerdict` ; un clic dessus, « ? » compris, ouvre « Entreprise », demande d'Aubin, 02/01/2027) + `SheetTabs`, chaque onglet portant son avis (`useGlance.ts`, `glance.ts`). ETF ou fonds : ni « Entreprise » ni « Prix », « Dividende » seulement s'il en verse ; sans onglet, l'avis passe dans `ChartAside`.
  Un seul avis par sujet : le prix = onglet « Prix » (`ValueSheet`), l'entreprise = `scoreVerdict` (sinon `companyVerdict`), aussi sur `TitleCard`. Un seul pour / contre : `ScoreCard` en haut d'« Entreprise » ;
  `CompanySheet scored` et `WhyPrice` ne donnent que des chiffres, sans pour ni contre. Devise du graphique = celle des bougies, pas `line.toEur`.
- Colonne repliée, trois onglets : « Mes titres », « Watchlist », « Entreprises notées » (choix d'Aubin, 31/12/2026), chacun avec son « À regarder aujourd'hui ».
- `TitleColumn` (choix d'Aubin, 01/01/2027) : une seule colonne à gauche, « Mes titres » puis « Watchlist », la même sur la page et à côté de toutes les fiches. Sur la page, ses titres remplacent les onglets (`show`) ; repliée, la page reprend les onglets, et un bouton « Liste » (`ListButton`) la rouvre.
  Jamais de bande verticale. `useTitleColumn` : clé `noobtrack-colonne-titres`, ouverte au départ si la fenêtre fait 1600 px une fois le zoom compté (`roomyWindow`). `PageColumn` : la fiche ouverte depuis « Mes titres » dit à la colonne de la page où elle en est ; ailleurs, la fiche apporte la sienne. `useTitleGroups` = les deux listes.
  `useSheetTitles` change de titre dans la fiche déjà ouverte (l'onglet reste) ; un titre de la liste de la page repasse par la page (`list.go`, qui a Acheter / Vendre).
- `SheetNav` : flèches entre les fiches (`list` passé à `LineSheetModal` ; l'onglet reste ; la fenêtre et la liste ne bougent pas, `HeldContent` remonte le contenu par `key` et garde une image de l'ancien jusqu'au nouveau graphique). `useTitleSheet` = fiche d'un titre non détenu. Aides « ? » : `analysis/Help.tsx` + `helpTexts.ts`.
- Onglet « Cours » (choix d'Aubin, 28/12/2026) : graphique avec son RSI dedans, une seule colonne légère à droite (cours, gain sur le PRU, 52 semaines, tendances, `NextDates` (résultats non estimés, dividende « vers mai » d'après l'an dernier ; rien si inconnu), soutiens sur une ligne, le détail au survol), `Peers` dessous seulement pour un ETF ou un fonds (les actions ont l'onglet « Concurrents »). Gain comparé à l'ETF seulement si la date d'achat est la vraie (`datedOrders`, pas `initial`). `TechReading` si le gros mouvement a moins de 5 séances. MM200 semaines `sma200w`, `fetchCandles(…, '10y')` par paquets de 12.
- Watchlist `analysis/Watchlist.tsx` + `watchlist.ts` (clé `noobtrack-watchlist`), fiche ouverte par `Analysis` (`open`), concurrents changés depuis une autre fiche dits par `WATCH_CHANGED`. Pastille `analysis/WatchBadge.tsx` (`useSignals`) ;
  `badgeOf` (`watchBadge.ts`) ne signale pas un titre seulement proche d'un niveau. Alertes en un seul endroit : `alertList.ts`, `AlertsCard`.
- Onglet « Concurrents » (choix d'Aubin, 01/01/2027, `PeersSheet`, `usePeers`) : note, PER, ventes, marge, dette (`/api/comparer`, `server/compare.ts`, `peerFigures.ts`, Yahoo, mêmes calculs que les notes ; banque = gain sur l'argent des actionnaires), puis « Leur cours » (`Peers`).
  Liste par métier faite à la main `trades.ts` (un métier par ligne, 4 concurrents au plus, seulement des noms et des codes), proposée avant Yahoo ; `peersAuto` 3 = proposé avec elle, une entreprise retirée ne revient pas.
- Sans métier dans la liste : `/api/concurrents` (`server/peers.ts` : recommendationsbysymbol du titre et du ticker sans place, même industrie seulement, via la recherche Yahoo ; ticker sans place seulement si `sameCompany`), `Holding.peersAuto` (2 = suggérés avec cette règle avant la liste par métier) ;
  watchlist : `PeerStore`, `WatchItem.peers`.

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

### « Son bilan » (`BalanceCard`, `src/balance.ts`, `/api/bilan`)
- France et États-Unis seulement (choix d'Aubin, 30/12/2026), et toujours les derniers comptes parus, sinon rien : « je veux pas de chiffre outre daté ». Afficher la date ne suffit pas.
- États-Unis : SEC (`parseSec`). France : Yahoo (annuel et semestriel) ou `bilans.json` (rapports lus à la main, lu sur GitHub `main`), et le registre info-financiere.gouv.fr par ISIN dit si un rapport plus récent est paru (`newerReport`) : alors « attente », rien d'affiché.
- Compléter `bilans.json` : `scripts/bilans.ts` liste les entreprises en retard (`scripts/bilans-isin.json`) et leurs rapports ; `tests/logic/v52.ts` vérifie que chaque bilan tombe juste. Unités entières, ordre des colonnes variable, `shares` = actions émises moins celles que l'entreprise détient (absent = nombre de Yahoo). Seulement des rapports officiels, jamais Yahoo.
- Valeurs par action en euros (`toEur`), comme le cours de la fiche ; montants du bilan dans la monnaie des comptes. Tangible non dit si le goodwill et les marques de la SEC sont loin de Yahoo. Les titres hybrides (Eurofins) comptent dans les capitaux propres chez Yahoo : Eurofins reste en attente.

## Onglet « Prix » (`SheetTabs` 'prix')
- `analysis/value/*` : `ValueSheet`, `ValueBand`, `ZoneCards`, `TrendChart`, `Gauges`, `WhyPrice`, `Simulator`, `useZones` = deux premiers soutiens du graphique (zones de la vidéo d'abord) et le premier plafond au-dessus (`top`, sur le bandeau).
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
- `scores/CompanyFinder` (onglet « Entreprises notées » ; la fiche s’ouvre sur « Cours », choix d’Aubin, 01/01/2027), `scores/ScoreCard` : « 55 sur 100 : elle perd surtout des points sur… » en haut d'« Entreprise » (`partsOf` : points par partie, qui font toujours la note ; celle du graphique = ce qui reste, à 1 point près, absente du fichier). « L’analyse » = 5 parties écrites à la main par la tâche du soir pour quelques entreprises (`Analysis`, dernière colonne).
  Pas de « pépites » dans l’appli : test trop faible, choix d'Aubin.
- `fetchPricesBatch({ exact: true })` = symbole Yahoo pris tel quel (« EL » = Estée Lauder, pas EssilorLuxottica). Tests : `tests/logic/v34.ts`, `tests/e2e/scores_ui.py`.
- RSI d'une fiche : bande fine dans le graphique, aux mêmes dates (`chart/RsiTag`, `titleChart/rsiDays.ts`), nombre de bougies tapé au clavier (2 à 100, ni boutons ni pastilles : choix d'Aubin, `noobtrack-rsi-jours`, commun à tous les titres), rouge au-dessus de 70, vert sous 30. Signaux et pastilles : toujours `rsi10`.
