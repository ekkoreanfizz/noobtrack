# Noobtrack — fiche pour Claude

Appli française de suivi de patrimoine (React 18 + Vite 5 + TypeScript + Tailwind, recharts, d3-geo).
Livrée en `Noobtrack.exe` autonome pour Windows (serveur Node empaqueté avec `@yao-pkg/pkg`).
Utilisateur : Aubin, sur un PC Windows (le dossier `donnees` à côté de son exe = ses vraies données, ne jamais y toucher).

## Façon de travailler avec Aubin
- Répondre en français, simple, sans jargon. Ne jamais inventer une info : vérifier (web, code) ou demander.
- Il fait confiance : pour les retouches, coder directement sans redemander ni tout revérifier.
  Pour une **nouvelle fonction** visible, montrer un screen/maquette avant de coder.
- Grouper : une seule publication par lot de demandes.
- L'UI doit être soignée et intuitive (bulles de survol avec titre, pas de jargon, états vides utiles).

## Commandes
- Dev : `npx vite --port 5173 --strictPort` (APIs locales dans `server/localApi.ts`, branchées par Vite).
- Vérif rapide : `npx tsc -p tsconfig.app.json --noEmit && npx eslint src server --quiet`
  (écrire les espaces insécables en `\u00a0`, pas en caractère littéral).
- Tests logiques : `npx esbuild tests/logic/run.ts --bundle --platform=node --tsconfig=tsconfig.app.json --outfile=/tmp/run.js && node /tmp/run.js`
- Tests navigateur (Playwright Python, `pip install playwright pillow`) : `python3 tests/e2e/run.py [--part 1/3] [nom…]` lance l'appli sur le port 5173 et tous les tests (environ 15 min, ou les noms donnés), sans Internet et
  toujours au 25/12/2026 (`TEST_DATE` pour un autre jour) ; un test en échec est relancé une fois, seul. `release.yml` les lance avant chaque sortie : un échec bloque la publication. Un seul test, serveur dev lancé : `python3 tests/e2e/<page>_ui.py`.
  Un nouveau test écrit des lignes `OK`/`KO` et attend un élément (`wait_for`) plutôt qu'une durée.
  `tests/e2e/seed.py` remplit des données d'exemple (fictives).
- Exe : `npm run exe` → `release/Noobtrack.exe` (sans console, sous-système GUI patché dans `scripts/make-exe.mjs`).

## Publier une version (mise à jour en un clic)
1. Monter `version` dans `package.json` et écrire les nouveautés dans `NOUVEAUTES.md` (affichées dans l'appli).
2. Commit + `git -c push.negotiate=true push origin HEAD:main`.
3. GitHub Actions (`.github/workflows/release.yml`) fabrique l'exe et crée la release `vX.Y.Z` avec le SHA-256
   dans les notes (~2 min 30). Le dépôt `ekkoreanfizz/noobtrack` est public : rien de personnel dedans.
   Pousser un tag ou créer une release depuis la session est bloqué : passer par ce workflow.
- L'appli (`server/update.ts`) vérifie la release, télécharge, contrôle le SHA-256, renomme l'exe en
  `Noobtrack-ancien.exe`, met le nouveau, relance avec `spawn(exe, [process.argv[1], '--apres-maj'])`
  (avec pkg, l'entrée de l'appli doit être le 1er argument, sinon l'exe démarre en Node nu).
- Fin de message de commit :
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` et la ligne `Claude-Session: …` de la session.

## Organisation du code (`src/`)
- `types.ts` (AppState, multi-années), `defaults.ts`, `format.ts` (eur, fr, uid…), `fx.ts` (dollars), `theme.tsx`.
- Données : `store` (`src/store.ts`, jamais `localStorage` directement), clé `fin-tracker-v2`, + copie dans `donnees/noobtrack.json` via `/api/donnees` (`fileStore.ts`).
  Le serveur garde aussi une copie par jour (7 jours) dans `donnees/copies`.
- Positions calculées depuis `brokerOrders` (`positions.ts`). Exposition secteurs/pays : `exposure.ts`
  (presets d'indices/fonds par ISIN avec source et date, `note` = info, `caveat` = vrai doute « à vérifier »),
  `continents.ts`.
- Pages : `Dashboard`, `Savings`, `Portfolio` (+ `components/portfolio/*` : AccountView, OrderPanel + useOrderForm,
  History, Breakdowns, DcaSection, useLineEdits, NewAccountForm), `EmployeeSavings`, `RealEstate` (+ LoanSchedule),
  `Valuables` (objets de valeur : `valuables.ts`, prix et estimations à l'unité × `quantity`, `components/valuables/ValuableForm`,
  import Excel `components/valuables/ImportValuables` + `import/xlsxRead.ts` (lecteur .xlsx maison) + `import/valuablesImport.ts`, comptés dans `wealth.ts`),
  `Budget` (+ BudgetFlow, RealVsPlanned, StatementImport, Subscriptions), `TaxSimulator`, `BilanPage`,
  `Settings` (+ `components/settings/*`, UpdateCard). Pages chargées à la demande (`App.tsx`, LOADERS).
- Imports de relevés : compte courant Bourso (PDF texte, `statementImport.ts`), contrats AV/PER (OCR tesseract.js,
  `contractStatement.ts`, `contractApply.ts`, fichiers OCR copiés par `scripts/copy-ocr.mjs`).
- Serveur exe : `server/standalone.ts` (port 5173, s'arrête 3 min après la fermeture de la fenêtre),
  APIs dans `server/*.ts` (cours Yahoo, recherche, historique, dividendes, taux BCE).
- Pays/secteurs des fonds, par priorité : collé à la main (`h.exposure`, `PasteBreakdown`) > fiche vérifiée (`INDEX_PRESETS`)
  > justETF (`h.fetched`, `server/justetf.ts` + `fundFetch.ts`, lu à l'ajout puis tous les 3 mois ; 4–5 premiers seulement).
  Noms traduits dans `fundNames.ts`. Liste des sources : `components/portfolio/FundSources.tsx` (sous la carte des pays).
- Récap du jour (Vue d'ensemble) : `components/DailyRecap.tsx` + `recap.ts` (variation de la séance, comparaison à l'indice,
  ambiance par le VIX) ; serveur `server/market.ts` (`/api/marche` indices, `/api/actus` titres Google Actualités FR + Yahoo ; synthèse sans IA : `newsKind.ts` + `explainLine`). Variation du jour :
  `previousDayClose` dans `server/stockQuotes.ts` (clôture de la veille, pas `chartPreviousClose` qui date d'avant les 5 jours).
- Analyse des titres (onglet `analysis`) : `components/Analysis.tsx` + `components/analysis/*` (DividendSheet,
  DividendProjectionCard), calculs `dividendStats.ts` (historique 10 ans via `/api/dividends`) et `dividendProjection.ts`.
  Variation du jour partagée : `useDaily.ts`. Projection 3 scénarios : `ProjectionScenarios.tsx`.
- Onglet « Actualité du marché » 1.6.0 (`market`, `components/Market.tsx`) : `DailyRecap` en mode `page` (« La séance », toutes les lignes,
  relu toutes les 15 min), `SectorRotation both` (Europe + États-Unis, `market/RotationZone.tsx`, période « Aujourd'hui » = `days: 1`,
  `periodWords`), vidéo + lectures. Disposition migrée une fois (`migrate160`, `v: 160`).
  Gain du mois hors versements : `gainThisMonth` (`netWorthPeriod.ts`) ; gain du jour : `dayGain.ts`.
  Clic sur une ligne : `portfolio/LineSheet.tsx` (RiskSheet/DividendSheet + Acheter/Vendre). Concurrents suggérés : `/api/concurrents`
  (`server/peers.ts` : recommendationsbysymbol du titre et du ticker sans place, filtrés par industrie puis secteur via la recherche Yahoo),
  `Holding.peersAuto`. « nouveau » lu : `useSeen.ts`. Actions rapides : renvoyées toutes les 100 ms jusqu'à ce que la page les prenne
  (`e.preventDefault()` dans chaque écouteur).
- 1.6.1 : tuiles « en bref » d'Investissements `portfolio/InvestKpis.tsx` (indices partagés `useIndices.ts`) ; « La semaine »
  `market/WeekSummary.tsx` + `weekSummary.ts` (gain via `investGain` si un jour noté ~7 j avant, sinon estimation sur les lignes) ;
  fiche unique `analysis/LineSheetModal.tsx` (RiskSheet/DividendSheet = corps seuls), MM200 semaines `sma200w`, `fetchCandles(…, '10y')` par paquets de 12 ;
  courbe en € = quantités réellement détenues (`dailyPerformance` `invested`), graduations `niceTicks`. Europe : 19 fonds iShares STOXX 600.
- 1.6.2 : « Personnaliser » d'Investissements et d'Actualité du marché : `components/CustomBlocks.tsx` (`useCustomPage(clé)`,
  `CustomBlocks` = un groupe de cartes déplaçables entre elles, `CustomBar` = cartes masquées), clés `noobtrack-invest-layout`
  et `noobtrack-marche-layout` ; cartes de `Breakdowns` masquables une par une (`BREAKDOWN_LABELS`).
- 1.6.3 : secteurs groupés en 11 grands (`groupRotation` dans `sectorRotation.ts`, `members` dépliables dans `RotationZone`) ;
  watchlist `analysis/Watchlist.tsx` + `watchlist.ts` (clé `noobtrack-watchlist`) ; contrats lus par relevé : ETF à ISIN cotés
  automatiquement (`insurerQuotes.ts` : `isAutoQuoted`, `isManual`, garde-fou `plausible` ±25 %), PRU saisi `Holding.pruSaisi`
  (`portfolio/PruPrompt.tsx`, `setStatementPru` dans `contractApply.ts`). PER des secteurs repoussé (Yahoo demande un crumb).
- 1.7.0 : menu en 3 parties (`Sidebar.tsx` LINKS : Patrimoine / Investir / Suivi). Fiche : `analysis/PriceChart.tsx` (périodes 6 mois → Tout ;
  au-delà d'1 an points hebdo `toWeekly`, « Tout » = `/api/historique` range `max` en bougies mensuelles), figures `chartPatterns.ts`
  (levels, channel r² ≥ 0,6, doubles, maCross, recordGap, watchSignals) + textes `analysis/chartFigures.ts` + `ChartFigures.tsx`,
  `RsiCard.tsx` (RSI 10 j). Pastille `analysis/WatchBadge.tsx` (`useSignals`).
  Nicolas Chéron : `CHERON_CHANNEL`, `marketPointVideo`. Idées à venir : fichier du projet `idees-a-venir.md`.
- 1.7.1 : Actualité du marché en onglets Jour / Semaine (`noobtrack-marche-vue` ; période des secteurs pilotée par `days`/`onDays` de `SectorRotation`).
  Fiche `max-w-[min(1480px,96vw)]` ; `chartTrends.ts` (`trendLines` en log, `trends` CT/MT/LT), zones en bandes (`Level.lo/hi`, `otherZones`),
  menu `analysis/ShowMenu.tsx` (`noobtrack-fiche-afficher`). Concurrents de la watchlist : `PeerStore` (Peers ← RiskSheet ← LineSheetModal), `WatchItem.peers`.
- 1.7.2 : figures `chartShapes.ts` (triangle/biseau, headShoulders, cupHandle, flag, consolidation, compression) et `chartSignals.ts`
  (divergence RSI 10, pullBack, gaps sur high/low quotidiens) ; textes `analysis/shapeFigures.ts`, tracés `analysis/ShapeLayers.tsx` (`Figure.draw`) ;
  groupes « Afficher » `consolidation` et `signaux` allumés une fois (`noobtrack-fiche-afficher-172`). Seuils réglés sur marches aléatoires (~6 puces/graphique).
- 1.8.0 : onglet « Entreprise » (`analysis/CompanySheet.tsx` + `CompanyDetails.tsx`, `SheetTabs` 'entreprise', ISIN via ordres/holding ou `WatchItem.isin`).
  Serveur `server/company.ts` (`/api/entreprise` { isin } : GLEIF `lei-records?filter[isin]=` → filings.xbrl.org `/api/entities/{lei}/filings` → xBRL-JSON),
  lecture `server/companyFacts.ts` (`parseReport`, `mergeReports` ; fin de période exclusive → veille). Calculs `src/company.ts` (PER, perHistory, debtYears,
  piotroski, altman) + `companyPoints.ts`. Cache `noobtrack-entreprise` 30 j (`useCompany.ts`). Format vérifié sur Air Liquide ; ESEF ≈ 5 ans. US (SEC) et concurrents : plus tard.
- 1.8.1 : « À regarder aujourd'hui » `analysis/TodayList.tsx` + `today.ts` (`todayOf` : sorties de consolidation/triangle/drapeau, ETE et doubles confirmés, `watchSignals`) ;
  ouverture d'une fiche watchlist par l'événement `noobtrack-watch-open`. « En un coup d'œil » `analysis/Glance.tsx` + `glance.ts` (chart/company/dividendVerdict).
  `ShowMenu` : `SIMPLE` / `FULL` / `presetOf`, Simple imposé une fois (`noobtrack-fiche-afficher-181`). `volumeSpike` (≥ 2× la moyenne des 20 séances) dans `watchSignals`.
- 1.8.2 : supports historiques sur moyenne `src/maSupports.ts` (`bounces` : arrivée d'au-dessus à ±3 %, rebond +8 % (+6 % pour la 200 j) sans clôture −3 % ;
  ≥ 3 rebonds (5 pour la 200 j) et ≥ 3× les cassures ; ~10 % de faux positifs sur marches aléatoires), `Figure.ma` trace la moyenne (`mm50mByDate`), puce groupe `tendance`.
- 1.8.3 : MM50 mensuelle sur tout l'historique (`maSupports(daily, monthly)`, `PriceChart` lit `max` toujours, `TodayList` aussi) ; touche sur le plus bas du mois
  (±5 %, clôture ≥ −10 %), rebond +20 % en 12 mois, 6 mois au-dessus avant ; vérifié sur NVDA (2014, 2019, 2022). `touchNow`.
- 1.9.0 refonte du style : bandeau `rgb(var(--band-0..3))` + `--band-side` (menu) dans `index.css`, suivant la couleur (`.accent-*`, couleur libre
  calculée dans `theme.tsx`) ; cartes `DASH_FRAME` (et `.card`), boutons `.btn` arrondis, fenêtres `Modal` à en-tête coloré. Bandeaux :
  `dashboard/DashHero`, `savings/SavingsHero`, `employee/EmployeeHero`, `realestate/RealEstateHero`, `valuables/ValuablesHero`, `portfolio/InvestHero`,
  `market/SessionBand` (`BAND_CLASS`) et `WeekBand`, `budget/BudgetHero` (+ `budgetYear.ts`), `tax/TaxHero`, `bilan/BilanHero`.
  Vue d'ensemble : cartes en plus masquées une fois (`EXTRA_190`, `v: 190`). Investissements : `EnvelopesCard` → `AccountView` (« ‹ Tous les comptes »),
  `UpcomingDividends` (compte PEA/CTO, petite en vue globale), `DividendProjection` (vue globale). Épargne salariale : fonds `EmployeePlan.funds`
  (`employee/FundsModal`, `fundsTotal`/`moveIntoFund`) ; mouvements par livret/plan (`savings/AccountDetail`, `employee/PlanMoves`).
  Investir = Marché du jour (`market`) / Marché de la semaine (`marketWeek`, `useWeek`, `changeSinceMonday` : depuis la clôture du vendredi d'avant) /
  Mes titres (`analysis`, `TitleCard`) / Analyser un titre (`discover`, `TitleTool`, recherches `noobtrack-analyses-recentes`). Matières premières
  `market/Commodities.tsx` + `/api/matieres` (`server/commodities.ts`, contrats Yahoo `=F`, prix tels que Yahoo les cote). Fiche : résumé `sheetSummary`
  (`glance.ts`), « ? » `analysis/Help.tsx` + `helpTexts.ts`. Tests e2e : `show_all_dash(pg)` (seed.py) affiche les cartes masquées. Maquettes non retenues :
  branche `claude/maquettes-suivi`. Hors refonte : la version téléphone (PC seulement).
  Abonnements (Budget) : `subscriptions.ts` (`reviewSubscriptions` : hausse, nouveau, annuel qui revient, à résilier encore prélevé ; `subscriptionMarks`, `subscriptionSeen`),
  carte `Subscriptions.tsx` (coût par mois + alerte principale, « Voir le détail »), alerte dans « À faire » (`todos.ts`). Variation du jour : si Yahoo n'a pas
  la clôture de la veille (barre sans clôture), `previousDayMissing` → barres horaires (`stockQuotes.ts`). Dev avec Yahoo : `NODE_USE_ENV_PROXY=1 npx vite …`.
- 1.9.1 : zoom automatique de toute l'appli `src/uiZoom.ts` (`uiZoomFor(w,h)` = largeur/1440 bornée par hauteur/820, 0,8–1,4 ; `zoom` + `--ui-zoom` sur <html>) :
  hauteurs en vh → `calc(Nvh/var(--ui-zoom,1))`, positions écran (getBoundingClientRect, clientX) → diviser par `currentUiZoom()` (RowMenu, ExposureMap).
  Dates des courbes `src/chartDates.ts` (`axisDate` jour/mois si ≤ 92 j, `monthTicks`, `periodWords` « depuis le … »). Projection des dividendes refaite
  `portfolio/DividendProjection.tsx` (clé `projection-dividendes-v2`, 10/20/30 ans, `byYear` de `projectDividends`).
- 1.9.2 : page « Ressources » (`resources`, `components/Resources.tsx`) : `market/ResourcesBand`, `VideoTitles` + `VideoTitleCard`, `VideoTitleModal` (lecteur officiel
  youtube-nocookie `?start=` à côté de `PriceChart`), `TuesdayPoint`, `Readings`. Titres lus dans les chapitres : `videoTitles.ts` (`titlesOf` : table de noms → symbole
  vérifiée sur Yahoo, sinon `searchTitles` = nom exact seulement, clé `noobtrack-titres-video`), `useVideoTitles.ts` (`seenKey` : titres vus). `VideoWeek` dans Marché de la semaine.
  Flux : listes automatiques de YouTube `playlist_id=UULF…` (vidéos longues) et `UULV…` (directs), car le flux d'une chaîne n'a que 15 vidéos, courtes comprises.
  Aucune image de la vidéo dans le dépôt (public).
- Page « Secteurs » (`sectors`, `components/Sectors.tsx` + `components/sectors/*`) : une période pour toute la page (1S 1M 3M 6M 1A, `SECTOR_PERIODS`), comparée à
  la même durée juste avant (`sectorMoves.ts` : `sectorGap` → repart / toujours devant / décroche / toujours derrière / pas net si l'écart est trop petit ou change
  de signe en décalant le début). 11 fonds SPDR par zone (`sectorFunds.ts` : `SECTOR_FUNDS`, textes, `USUAL` = médianes 2014-2026 de Damodaran, `FALLS`).
  « Cher ou pas » `verdictOf` : PER et prix/valeur comptable face au marché, contre `USUAL`. Valorisations du jour `server/sectorValues.ts` (`/api/secteurs-valeur`,
  pages ssga.com, 1 fois par jour, `useSectors.ts`) : leurs conditions interdisent de recopier les chiffres → ne jamais en mettre dans le dépôt.
  Sous-secteurs (1.9.14) : `subSectors.ts` (`SUBS` : un fonds s'il suit le thème seul, sinon un panier de grandes entreprises à poids égal, en euros ; `subSeries`), lus après les
  grands secteurs (`useSubSectors.ts`). Carte `BigMoves` (5 devant, 5 derrière) et onglet « Tout le détail » `AllSectors` ; la carte, la fiche et le tableau restent sur les 11 grands
  secteurs (choix d'Aubin : rien à déplier). Un cours manquant dans un panier = pas de chiffre. Pas de « cher ou pas » par sous-secteur (aucune source).
  « Où va l'argent » (Marché du jour / de la semaine) = version courte de Secteurs, mêmes fonds : `market/MarketSectors.tsx` + `useShortMoves.ts` (séance : variation de chaque cotation, car il manque
  parfois des jours dans les barres Yahoo des fonds européens ; semaine : mêmes chiffres que « 1S »), clic → `sectorsOpen.ts`. `SectorRotation`, `RotationZone` et les 19 fonds iShares sont supprimés.
- 1.9.3 : « Ressources » simplifiée : 3 `resources/SourceCard` (une action chacune) puis une seule liste de titres toutes sources réunies (`Resources.tsx`, `places` = où on en parle ;
  titres de l'utilisateur en premier, étiquettes `resources/Tie`, `useMine`). Fenêtre unique `VideoTitleModal` (vidéos à la minute, phrases `Quotes`, graphique) ; articles dans une fenêtre
  (`Readings` + `ArticleView`) ; parties du mardi `PartModal`. Collage en un clic `PasteButton` (presse-papiers, sinon zone de texte).
  Lecture de textes sans IA `textTitles.ts` : `readArticle` (parties par titre, thèmes par mots-clés, phrases à la première personne citées telles quelles ; une phrase
  sur un autre nom n'est pas attribuée) et `readTranscript` (minute de chaque titre). Noms en plus : `titleNames.ts` (symboles vérifiés sur Yahoo).
  Les sommaires de Nicolas Chéron ne nomment aucun titre → transcription collée par l'utilisateur (`useMarketPoint`, clé `noobtrack-transcriptions`).
  Articles de Marc Bond payants depuis mi-novembre 2026 (flux coupé, « Read more ») → article collé (`useArticles`, clé `noobtrack-articles-lus`) ; seul le résultat est gardé, jamais le texte.
- 1.9.4 : courbes des bandeaux. `trackingStart` (`netWorthPeriod.ts`) : la courbe et le gain partent après les jours de saisie (dernier saut > 10 % du 1er mois) ;
  `investGain` additionne jour par jour et écarte un saut invraisemblable (ligne saisie avec sa plus-value déjà acquise). Durées trop longues grisées : `PeriodButtons` + `openPeriod`.
  `fetchPricesBatch` : une ligne connue par son ISIN (PER/AV) était introuvable, car le vrai serveur répond avec le symbole. `noQuoteToday` : lignes sans cours du jour.
- 1.9.5 : Fiscalité et Bilan. `tax.ts` : `Household` (seul/couple, parent isolé), `householdParts`, plafonnement du quotient familial (`qfCapped`, `bracketParts`), `computeDons`
  (au-delà du plafond à 75 % → 66 %) ; exemples de service-public.gouv.fr dans `tests/logic/v25.ts`. `paramsForIncomeOf` (`rates.ts`) : barème voté `impotVote` de `taux.json` tant que le
  barème officiel de l'appli est celui de l'année d'avant (à retirer quand `impot.year` passe à 2027). `placementTax.ts` + `tax/PlacementsCard` (impôt par compte si tout était retiré,
  ventes du CTO). `taxReview` : `yearEnd` = carte « Avant le 31 décembre ». `tax/Household`, `tax/Lever`, `tax/ReviewList`. `bilan.ts` : écart poste par poste, `posts`
  (`bilan/PostsTable`), `savedFrom` (taux d'épargne sur les mois suivis), `statementMonths` (relevé ou budget prévu, mois par mois).
- 1.9.6 : « Ressources » en onglets (vendredi / mardi / lectures), tout dans la page : `resources/PlayerView` (lecteur + une colonne à côté : `SummaryList` d'abord, puis les titres), `TitleChart`, `PasteSteps` ; `SourceCard`, `PartModal`
  et `VideoTitleCard` supprimés. Résumés des vidéos `resumes.json` (racine) : écrits par Claude à partir de la vraie transcription (bouton « Afficher la transcription » de YouTube, dans le navigateur de l'appli
  Claude sur le PC d'Aubin), avec nos mots, la minute de chaque point, `symbol` = graphique, `titles` = ce qu'il dit de chaque titre (`text`, relié par la minute), et la liste elle-même si le sommaire n'en nomme pas (symboles vérifiés sur Yahoo).
  Lus sur GitHub `main` par `/api/resumes` (`server/summaries.ts`) : pousser ce seul fichier sur `main` met l'appli à jour sans nouvelle version. Ne jamais y mettre la transcription elle-même.
- 1.9.7 : « Préparer ma déclaration », ouverte depuis Fiscalité (`tax/TaxReturnPage` + `tax/ReturnLines`, calcul `taxReturn.ts`) : cases à remplir / préremplies à vérifier / rien à déclarer.
  Coches `taxProfile.declared` (montant au moment de la coche : s'il change, la ligne est à refaire). Jusqu'à fin juin la page s'ouvre sur les revenus de l'année d'avant (`declaredYear`, écrits dans cette année-là par
  `setYear`). Changement d'année : `profileForNewYear` garde le foyer et le revenu, remet versements, dons et prélèvements à zéro. PERCO (ancien) jamais déductible, PER collectif oui. 3VG et 6NS ne sont pas préremplies.
  Numéros de cases = formulaire 2026 (`BOXES_CHECKED_FOR`) : à revérifier en avril 2027 (attention à 7UD, dédoublée en 7UQ en 2026 seulement à cause du plafond changé en cours d'année).
- 1.9.8 : graphique des titres refait, `lightweight-charts` (logo et lien TradingView à garder). `PriceChart` = tendances CT/MT/LT puis `analysis/chart/TitleChart`
  (à la demande) ; React dessine tuiles, outils, menus (`components/analysis/chart/*`), le reste est dans `src/titleChart/` : `engine.ts` (classe `TitleEngine`), `paintZones`/`paintDrawn`
  (dessin sur canvas), `pointer.ts` (outils), `zones.ts` + `reading.ts` (zones et canal calculés sur les mois), `videoZones.ts` (prix relevés dans les vidéos, toujours avec leur date ;
  clôture d'un mois sous la zone = « cassée depuis la vidéo »), `backtest.ts`, `store.ts` (tracés et alertes par titre, clé `noobtrack-traces`), `settings.ts` (clé `noobtrack-fiche-graphique`).
  Bougies 1H 1J 1S 1M (`/api/historique` ranges `heures` et `jours`), cours non ajustés des dividendes, échelle linéaire ; moyennes M10 M30 M200
  (en nombre de bougies, comptées sur l'unité affichée), pas de menu Affichage. `excess.ts` : une mèche d'excès (> 10 % sous le corps, 2× la mèche habituelle, seule dans son trimestre) ne porte pas un support. Remplace `ChartFigures`, `ShowMenu`, `ShapeLayers` et les périodes
  cités plus haut. Test : `tests/e2e/graphique_ui.py [largeur hauteur]`, logique : `tests/logic/graphique.ts`.
- 1.9.9 : « Mon année », ouverte depuis Bilan (`bilan/YearStoryPage` + `bilan/YearBand`, calcul `yearStory.ts`), imprimable sur une page. Part de `trackingStart` (jours de saisie écartés).
  `yearLines` : performance de chaque ligne sur l'année (cours du 1er janvier, ou prix payé, ou cours du jour d'ajout si `initial`), achats et ventes compris, sans dividendes ; ligne écartée si le cours est à plus de 40 %
  du prix payé (division, autre devise). « Même rythme » seulement à partir de 3 mois suivis. Jusqu'à fin mars la page s'ouvre sur l'année passée (`storyYear`). Impression : `usePrinting`.
- 1.9.10 : zoom du menu, `ZoomControl` (en bas de `Sidebar`, à côté de Réglages), 70 à 130 % **du zoom automatique** (`setUserZoom`, clé `noobtrack-zoom`) ; test `tests/e2e/zoom_ui.py [largeur hauteur]`.
- 1.9.12 : flux YouTube en panne (503 partout, y compris hors de chez Aubin, le 24/12/2026) → `useLastVideo.ts` : dernière vidéo lue (`noobtrack-derniere-video`) ou celle du dernier résumé
  si elle est plus récente (`lastKnown`), un message, nouvel essai toutes les 5 min. Pour écrire un résumé quand le flux est en panne : lire la page de la chaîne dans le navigateur de l'appli Claude.
- 1.9.13 : page « Agenda » (`agenda`, `components/Agenda.tsx` + `components/agenda/*`, calcul `agenda.ts`, `useAgenda.ts`) : taux, inflation et emploi = `agenda.json` (racine, dates des calendriers officiels, heures de Paris),
  lu sur GitHub `main` par `/api/agenda` : pousser ce seul fichier (monter `updated`) met l'appli à jour sans nouvelle version. Dates 2028 à ajouter fin 2027. Son `results` = date lue sur le site d'une entreprise,
  prioritaire sur Yahoo. Résultats : calendrier Yahoo `calendar-events?tickersFilter=` (sans crumb, 4 mois, estimations écartées), lu 2 fois par jour, clé `noobtrack-agenda`. Géants suivis : `agendaCompanies.ts`.
  Yahoo n'a jamais de date pour LVMH ni Roche. Tests : `tests/logic/v29.ts`, `tests/e2e/agenda_ui.py`.
- 1.9.15 : cours des fonds d'un PER/AV : cotations `.IL` jamais prises (Yahoo les laisse figées des semaines), `KNOWN_LISTING` (`server/stockQuotes.ts`), repère `statementPrice` (relevé) même si la ligne a été modifiée
  (`manualPrice` effacé), `believableDay` (ETF : plus de 20 % dans la journée = faux). Courbes : `timeAxis` + `t: dayMs(date)` (jours à leur vraie distance), durée `1w`, `PeriodButtons` n'affiche que les durées ouvertes.
- 1.9.16 : mot de passe obligatoire avec Noobtrack.exe (pas en dev, où il n'y a pas de dossier `donnees`). `src/store.ts` remplace `localStorage` partout (règle eslint) : une fois l'appli ouverte,
  les valeurs vivent en mémoire et sont écrites chiffrées (`noobitracker-coffre` dans le navigateur, même format dans `donnees/noobtrack.json`, les copies et les sauvegardes). Seuls le thème et le zoom restent lisibles.
  `src/vault/` : `crypto.ts` (AES-256-GCM, clé de données emballée par mot de passe PBKDF2 600 000, clé de secours, Windows Hello « prf »), `session.ts` (ouverture, verrou, choix des données), `window.ts` (une fenêtre à la fois),
  `idle.ts`, `copies.ts` (chiffre les anciennes copies via `/api/copies`), `ways.ts`, `remember.ts` (propose au navigateur d'enregistrer le mot de passe). Écrans `components/vault/*`, ouverts par `Gate` avant que `App` soit chargée. `Réglages` en onglets (`PageTabs`, `SecurityPanel`).
  Perdre mot de passe ET clé de secours = données perdues. `server/standalone.ts` envoie une règle de sécurité (`PROTECT`) : la page ne contacte que l'appli et le lecteur YouTube → tout nouveau site passe par une API de `server/`.
  Test : `tests/e2e/coffre_ui.py` (son propre serveur), logique `tests/logic/coffre.ts`. Pas de signature de mise à jour : sa clé serait dans le même compte GitHub, donc sans effet si le compte est volé.
- 1.9.17 : onglet « Chère ou pas ? » (`SheetTabs` 'prix', `analysis/value/*` : `ValueSheet`, `ValueBand`, `ZoneCards`, `TrendChart`, `Gauges`, `WhyPrice`, `Simulator`, `useZones` = deux premiers soutiens du graphique).
  Calculs `valuation.ts` (`marksOf` : médiane sur 10 ans, jour par jour, de cours ÷ chiffre par action × chiffre d'aujourd'hui ; repère compté avec ≥ 8 ans de chiffres ; banque = valeur comptable ; `positionOf` : 3 % de marge
  au bord, « Repères partagés » si le plus haut dépasse 2× le plus bas ; `worthOf`, `impliedGrowth`), textes `valuationWords.ts`, lecture et cache 7 j `useValuation.ts` (clé `noobtrack-valorisation`). Serveur `/api/valorisation`
  (`server/valuation.ts` + `valuationSources.ts`) : Yahoo (4-5 ans), SEC, rapports européens et CompaniesMarketCap croisés, par action et en actions d'aujourd'hui ; ne jamais mettre leurs chiffres dans le dépôt.
  La valorisation informe : elle ne crée, ne bloque et ne note jamais un signal (backtest MTTRADING : un PER bas n'est pas une raison d'acheter). Double lecture dans « À regarder aujourd'hui » (1.9.19) : `usePriceReads` + `secondReading`, ligne « Prix » sous le signe, rien pour un ETF.
  PER de l'onglet Entreprise : `afterSplits` (`epsFrom` = rapport d'où vient le bénéfice). Tests : `tests/logic/v30.ts`, `tests/e2e/chere_ui.py`.
- 1.9.18 : Investissements en onglets (`portfolio/tabs/*` : `InvestTabs`, `ScopePills` = un compte ou tous ; `returnRate.ts` rendement annuel, `portfolioRisk.ts`, `server/crises.ts`). Page `Credits` (`loans.ts`, `AppState.loans`,
  hors biens immobiliers ; `wealth.otherDebt` retiré du patrimoine, poste `loans` négatif dans l'historique, `loanExpenses` dans le budget). `reserve.ts` + `savings/ReserveCard`. « Ton brief » `brief.ts` + `dashboard/BriefCard`
  (remplace TodayCard et TodoCard), `marketDays.ts` = jours fermés d'Euronext, relevés pour 2026 et 2027 : ajouter 2028 fin 2027. Page `Future` (Avenir) : `retirement.ts`, `estate.ts` (barèmes de service-public.gouv.fr lus en décembre
  2026, à revérifier chaque année). Bilan en onglets (`readyMonth`). Automatismes : `automations.ts`, `settings/AutomationsPanel` ; tâche Windows à 18 h 30 → `Noobtrack.exe --veille` (`server/evening.ts`, `server/windows/powershell.ts`) qui lit
  `donnees/veille.json` (en clair : noms de titres et alertes, jamais de montants) ; dossier `releves` (`server/statementsFolder.ts`).
  Le Node de l'exe ne connaît que l'anglais : jamais `en-CA`, `sv-SE` ou `fr-FR` dans `server/*` (dates `MM/JJ/AAAA`), passer par `server/zoneDay.ts`. Tests : `tests/logic/v31.ts`, `tests/e2e/{credits,avenir,automatismes}_ui.py`.
- 1.9.20 : dividendes dans les courbes de performance (`dividendsOf` de `returnRate.ts`, au jour de détachement s'il est connu, `dailyPerformance({ dividends })`) ; comparaison à des ETF en euros qui réinvestissent
  (`BENCHMARKS` de `YearlyPerformance.tsx`, `old` = ancien indice enregistré). Hypothèses communes à Retraite et Projection : `assumptions` (`retirement.ts`, `state.retirement.rate` = moyen, `rateLow`/`rateHigh` = 2 points
  d'écart tant qu'ils ne sont pas saisis, `realRate` retire la hausse des prix). `prepay.ts` + `credits/PrepayWindow` : remboursement anticipé, mensualité inchangée, `breakEven` = rendement à battre, frais = maximum légal
  (fiches F1669 et F2440 de service-public.gouv.fr, à revérifier chaque année). « Ton brief » : `gainByName` (`dayGain.ts`). Tests : `tests/logic/v31.ts`.
- 1.9.21 : `channelTop` ne trace un haut de canal que s'il y a deux refus séparés depuis le départ de la bande (retour dans la moitié basse entre les deux, 18 mois) : l'auteur n'en trace pas
  sur Neurones (sommets 2024 et 2025 = un seul). `lastHigh` = dernier grand sommet en résistance (sous le corps si d'autres sommets ont buté là), pas s'il se confond avec le haut du canal.
  Épaisseur : `TitleEngine.thicken`, `lig.e` (bandes), `Drawn.w` (droites). `useCompany` : 2 lectures à la fois, sinon le navigateur (6 appels) retenait les cours du graphique.
- 1.9.22 : « ce que vaut ce signe » (`proofOf` de `titleChart/backtest.ts`, `TodayItem.tests`) : couleur hausse/baisse seulement si z ≥ 2, jamais pour un ETF (pas testé). `PriceNow` remplace `TechReading` si le gros mouvement a 5 séances ou plus.
  Case « Secteur » (`useSectorRead.ts`, 1 mois, toujours neutre) ; `sheetSummary` supprimé. `splitOf`/`most` (`valuation.ts`) : « plutôt chère / bon marché » seulement si la majorité des repères le dit. Semaine = depuis la clôture du vendredi d'avant,
  aussi pour « 1S » de Secteurs (`startOf`). `server/priceHistory.ts` : `missingDays`/`fillDays`, séances absentes des bougies quotidiennes de Yahoo refaites avec les heures. `perGain` (`todos.ts`). `useYearLines.ts` = même calcul par ligne dans Bilan et Mon année.
  `ErrorBoundary` : par carte dans `CustomBlocks` et `DashboardLayout`, par page dans `App`, par onglet dans la fiche. `household.ts` (`readHousehold`). Tests : `tests/logic/v32.ts`.
- 1.9.23 : « Marché » = onglets Jour / Semaine / Agenda (`market/MarketHead`, les `TabId` `market`, `marketWeek`, `agenda` restent ; `lastMarketTab` = dernier onglet, seulement depuis le menu ; un lien ouvre l'onglet voulu).
  « Analyser un titre » (`TitleTool`) et la watchlist sont dans `Analysis` (Mes titres), plus de page `discover`. Projection sous Retraite (`curve`). `FoldCard` = carte repliée sur une ligne (clé `noobtrack-cartes-ouvertes`) : Composition et Frais
  (`RealFees` + `FundCosts`), réaffichées une fois (`BREAKDOWN_BACK`). « À regarder aujourd'hui » : couleur = 5 dernières séances (constat, choix d'Aubin), `approach.ts` = ligne « Position » (à 3 % près) ; remplace la couleur selon z de la 1.9.22.
  Tests : `tests/e2e/leger_ui.py`, `page_marche(pg, onglet)` dans `seed.py`.
- 1.9.24 : « Personnaliser » = colonne à côté de la page (`CustomPanel` : lignes à glisser, interrupteurs, Annuler, Ordre d'origine), même composant `CustomCards` pour Vue d'ensemble, Marché et Mes comptes ;
  `html[data-perso]` réserve la place. Mouvements dans `src/motion.ts` (rien si Windows est réglé sans animations), entrée de page `.page-in`, `FoldCard` déplié en hauteur.
  Budget : flèches d'une année à l'autre (`stateFor`, `setYear`), le mois importé s'ouvre après l'import. Tests : `tests/e2e/{perso,budget_janvier}_ui.py`.
  Budget réel : `budgetReal.ts` (`realMonth`, `lastImported` = mois ouvert par défaut, car Aubin importe une fois le mois terminé), `budget/RealHero` (pas de « resté » sans revenu lu ; virement reçu inconnu
  → « C'est un revenu ? »), `MonthBars`, `PlanRows`, le reste en `FoldCard`. Virement reçu nommé salaire/paie/rémunération = Revenu (`statementImport.ts`).
  Animations (~¼ s, rien d'autre) : fermeture douce `useSoftExit.ts` (copie figée de l'élément ; `Modal`, `Toast`, `SideSheet`), marque qui glisse `slidingMark.ts` (un seul écouteur, lancé dans `App`), `Unfold`,
  `Loading` (formes grises, à la place des « Lecture… » dans les cartes), `Amount` (ancien → nouveau montant ; jamais depuis zéro). Pas de courbe redessinée ni d'effet au défilement.
  Tests : `tests/logic/v33.ts`, `tests/e2e/anim_ui.py`, `show_all_invest(pg)` (`seed.py`) affiche les cartes d'Investissements masquées au départ.
- 1.9.25 : zones des vidéos publiques du 16/10, 13/11, 11/12 et 18/12/2026 ajoutées à `videoZones.ts` (jamais celles des vidéos réservées aux abonnés : le dépôt est public). Titre sans vidéo : `reading.ts` montre
  les 3 meilleures zones calculées sous le cours (`TitleData.floors`) ; « support le plus proche » ajouté seulement en Complet ou s'il y a une vidéo. `offExcess` laisse en place une zone tenue par un ancien sommet.
  « Vue par Tino le … » dans la fiche : `titleChart/lastSeen.ts` (vidéos publiques et `resumes.json`, rien après 2 mois ; choix d'Aubin : discret, pas de carte ni de critères). `useZones` : zones de la vidéo d'abord.
  Sur 19 graphiques de Tino arrivés après l'apprentissage : 25 de ses 37 zones retrouvées au lieu de 21 (mais ils ont servi à choisir ce réglage) ; 163 au lieu de 158 sur 222 pour les anciens.
- 1.9.26 : `titleChart/compare.ts` (`Whose` dans les réglages du graphique : tracés de Tino, de l'appli, ou les deux ; `aloneData` = le titre lu sans les vidéos), `rsiPane.ts` (RSI 10 dans une 2e bande de
  Lightweight Charts, éteint au départ), boutons Volume et RSI. `BANDS` de `videoZones.ts` = droites de Tino ; un support cassé de 5 % en clôture mensuelle depuis la vidéo disparaît (`standing`).
  `maSupports.ts` → `contacts` / `openContacts` : retour sur la M100 ou la M200 en semaines après 10 semaines au-dessus (116 actions, 20 ans : 66 % de rebonds contre 59 et 58 ; M10, M30 et M50 : pas mieux que le hasard, non ajoutées).
- 1.9.27 : « Prélèvements à vérifier » (Budget) : `debitChecks.ts` (`reviewDebits`, relevés des 62 derniers jours : même montant pris 2 ou 3 fois, premier prélèvement d'un nom, montant au moins doublé, gros paiement jamais vu),
  carte `DebitChecks.tsx`, rappel dans « À faire », lignes notées normales dans `debitsSeen`. Jamais le mot fraude : « à vérifier ». Rien n'est dit deux fois avec Abonnements (`unusualJump`, nouveau prélèvement seul).
  Tests : `tests/logic/debits.ts`, `tests/e2e/debits_ui.py`.
- Notes des entreprises et actualité du soir (1.9.28) : `scores.json` et `actualite.json` (racine), lus sur GitHub `main` par `/api/scores` et `/api/actualite` (`server/scores.ts`) : pousser ces seuls fichiers met l'appli à jour.
  Seulement nos notes, nos phrases et les liens des sources : jamais les chiffres de Yahoo ou de CompaniesMarketCap. Lecture et recherche `scores.ts`, `useScores.ts` (1 h) ; `market/DayNewsCard.tsx` (Marché du jour), `scores/CompanyFinder` (onglet
  « Trouver une entreprise » de Mes titres), `scores/ScoreCard` (haut de la fiche). « L’analyse » = 5 parties écrites à la main par la tâche du soir pour quelques entreprises (`Analysis`, dernière colonne). Pas de « pépites » dans l’appli : test trop faible, choix d'Aubin. `useTitleSheet` = fiche d'un titre non détenu ;
  `fetchPricesBatch({ exact: true })` = symbole Yahoo pris tel quel (« EL » = Estée Lauder, pas EssilorLuxottica). Tests : `tests/logic/v34.ts`, `tests/e2e/scores_ui.py`.
- 1.9.29 : « Chère ou pas ? », départ du simulateur plus prudent : `startPlan` (croissance passée, 8 % par an au plus ; `soldAt` = PER de revente jamais au-dessus du PER payé ni du PER habituel, 30 au plus), aussi pour chaque zone tant que
  l'utilisateur n'a rien réglé (`own`). Raison : sur 100 grandes entreprises, celles dont le bénéfice avait monté de 12 à 20 % par an pendant 5 ans ont ensuite fait 5 à 9 % ; ces calculs ne prédisent presque pas le rendement réel.
- 1.9.30 : fiche allégée (demande d'Aubin : rien en double, rien de chargé en haut). En haut : `ScoreLine` (note et `shortVerdict`, sans prix ni graphique) puis `SheetTabs`, chaque onglet portant son avis (`useGlance.ts`, remplace la carte `Glance`).
  Un seul avis par sujet : le prix = onglet « Prix » (`ValueSheet`, ex-« Chère ou pas ? »), l'entreprise = `scoreVerdict` (sinon `companyVerdict`), aussi sur `TitleCard`. Un seul pour / contre : `ScoreCard` en haut d'« Entreprise » ; `CompanySheet scored` et `WhyPrice` ne donnent
  que des chiffres, sans pour ni contre. `PriceChart trendsBelow` = tendances sous le graphique, en durées (1 mois, 2 mois et demi, 10 mois). Case « Secteur » et `useSectorRead` supprimés. Devise du graphique = celle des bougies, pas `line.toEur`.
- 1.9.31 : fiabilité. `investGain` garde toute variation, même forte, tant que rien n'a été saisi (`isMarket` : versements notés déduits, une ligne saisie ne peut pas faire perdre plus que son coût) ; `trackingStart(rows, pf)` ne prend plus une chute des marchés pour une saisie.
- 1.9.31, suite de l'audit : `SheetNav` (flèches entre les fiches, `list` passé à `LineSheetModal` ; l'onglet reste, le contenu est remonté par `key`) ; graphique agrandi dans `TitleChart` (Échap le quitte avant la fiche) ; `alertList.ts` et `AlertsCard` ; `badgeOf` (`watchBadge.ts`) ne signale plus un titre seulement proche d'un niveau ; `appearance.menuAmounts` (allumé par défaut) ; `said.ts` : erreurs de réseau en français ; `backup.ts` : une sauvegarde complète enlève les clés qu'elle n'a pas.
- 1.9.31 : tout grand cadre de haut de page porte `page-band` (hauteur commune dans `index.css`, dès 1024 px), ses cases portent `band-foot` (posées en bas), sa colonne est en `flex flex-col` et son graphique en `flex-1`. Contrôlé par `tests/e2e/hauteurs_ui.py`.
- 1.9.31, Investissements : activités des actions dans `industries.ts`, `useIndustries.ts` (clé `noobtrack-activites`) et `server/industries.ts` (`/api/activites`), montrées par `SectorRing` ; `RealizedCard` ; largeur des cartes par `widthsOf` (`DashboardLayout`) et `linesOf` (`CustomCards`) ; `wholePercents` (`format.ts`) : pourcentages entiers qui font toujours 100 ; `DividendProjection` suit `assumptions(state).rates`.
- 1.9.31, Immobilier : `realestate/*` (`House` = dessin rempli à la part possédée, `AssetTile`, `AssetDetail`, `AddProperty` en 3 étapes, `PropertyForm`). Changement de prêt `loanChange.ts` (`compareLoans`, `changeLoan`, `undoLoanChange`) + `LoanChangeWindow` : les anciens prêts vont dans `asset.pastLoans` (`PastLoan`), `loanSchedule` enchaîne toutes les périodes, `loanExpenses(state, 'AAAA-MM')` = mensualité du mois voulu. Pénalités préremplies au maximum légal, garantie et dossier laissés vides. `ROUNDING` : le reste d'arrondi part avec la dernière mensualité.
  Objets de valeur : `shelves.ts` (`guessShelf` = rayon proposé d'après le nom, `Valuable.shelf` = rayon choisi), `valuables/*` (`Showcase`, `ObjectList`, `ObjectWindow`, `PriceRound` = prix à la chaîne, `Drawing` = dessins maison, aucune image). Vue gardée dans `noobtrack-objets-vue`.
  Animations : `useGlide.ts` + `GlideBox` (lignes marquées `data-glide`), `useSlideIn`, `savedMark.ts` (« Enregistré » là où était un bouton « Enregistrer… » qui a fermé sa fenêtre, muet si un message apparaît), `SaveButton` (confirme sur place). Tests : `tests/logic/v38.ts`, `v39.ts`, `tests/e2e/{immo,valuables,anim}_ui.py`.
- Agenda (1.9.31) : `agenda/OwnResults.tsx` (« Résultats de tes titres », 8 puis « Voir N de plus », seul endroit qui dit « Date pas encore trouvée ») ; `bySector(events)` écarte les secteurs sans date. `agenda.json` › `results` : dates lues sur le site de l'entreprise, jamais sur un calendrier tiers (dates estimées ou fausses).
  Fichier de données illisible : `GET /api/donnees` répond `probleme: 'abime' | 'bloque'`, `prepare()` donne `damaged` / `blocked`, `vault/DamagedScreen.tsx` propose les copies lisibles (`goodCopies`, `takeBack`). Le fichier abîmé part dans `copies/*.abime` et n'écrase jamais une bonne copie ;
  écriture vidée sur le disque avant d'être renommée (`writeWhole`). Trois échecs d'enregistrement de suite : `fileMirror.failing`, bandeau `StorageAlert`. Mise à jour : `download` abandonne si la connexion coupe ou se tait 30 s, bouton « Réessayer ».
  Chiffres : le Bilan déduit les remboursements des dépenses ; un dividende est noté dans la devise de son compte, toujours passer par `dividendEur` (`returnRate.ts`) pour l'additionner ; la projection des dividendes est en euros d'aujourd'hui (`realRate`, hausse des prix d'Avenir), les ajouts la suivent.
  `dailyPerformance` : base du jour = valeur de la veille + achats du jour, sans retirer les ventes (une vente, ou un aller-retour dans la journée, ne change pas le pourcentage). Une durée plus longue que l'historique compte le premier jour, dans la bande comme dans l'onglet Performance. Test `tests/logic/v36.ts`.
  Affichage : classe `.amount-boxes` (`index.css`) pour toute rangée de cases avec des montants ; `savings/QuickMove.tsx` note un versement sur la carte du livret, `MoveModal` ne sert plus qu'aux intérêts et aux anciens mouvements, moyenne `paidPerMonth`. Test `debordements_ui.py` (détecteur `debords.py`).
- Lectures 1.5.0 : `Readings.tsx` (Substack) via
  `src/feeds.ts` et `server/feeds.ts` (`/api/flux`, seulement `*.substack.com/feed` et les flux de chaîne YouTube).
  Zone Bourse : leurs CGU interdisent toute reprise, même un lien sans autorisation → ne pas l'utiliser.
- Divers : `allocation.ts` (répartition cible), `dividendsAuto.ts`, `bilan.ts`, `subscriptions.ts`, `todos.ts`, `undo.ts`.

## À savoir
- Nom affiché : « Noobitracker » (choix d'Aubin, 23 déc. 2026). Gardent l'ancien nom, sinon mise à jour ou données perdues : le dépôt, `Noobtrack.exe`
  (`ASSET` dans `server/update.ts`, qui ne suit pas la redirection d'un dépôt renommé), `donnees/noobtrack*.json`, les clés `noobtrack-…`.
- Icône : dessin `public/icons/noobtrack.svg`, logo du menu `components/LogoMark.tsx`, icône de l'exe `scripts/noobtrack.ico` posée par `scripts/exe-icon.mjs`
  (à la place de celle de Node.js, mêmes octets). Fichiers gardés 1 an en cache : si l'icône change, monter `?v=` dans `index.html` et le manifeste.
- Yahoo refuse un User-Agent de navigateur complet : garder l'UA court des fichiers `server/*`.
- Les fichiers de plus de ~300 lignes ont été découpés : garder des fichiers courts.
- Ne jamais committer de données personnelles (relevés, montants réels d'Aubin) : le dépôt est public.
