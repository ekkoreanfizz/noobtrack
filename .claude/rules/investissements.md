---
paths:
  - "src/components/{Portfolio,Dividends,PerformanceCurve,YearlyPerformance,ExposureMap,ExposureEditor,PeriodButtons,AllocationCard,NetWorthCard,ContractImport,ContractEvolution,MissingQuotes,RealFees,ProjectionScenarios,Repartition}.tsx"
  - "src/components/portfolio/**"
  - "src/components/analysis/Dividend*.tsx"
  - "src/{positions,allocation,chartDates,exposure,exposureLines,continents,fundFetch,fundNames,indexFunds,industries,quotes,insurerQuotes,contractApply,contractStatement,contracts,wealth}.ts"
  - "src/{contractPerf,dailyPerformance,netWorthPeriod,returnRate,portfolioRisk,realized,fees,splits,lineCloses,dividendStats,dividendProjection,dividendsAuto}.ts"
  - "src/{useDaily,useAutoQuotes,useIndustries,keptCloses,useWarmCloses}.ts"
  - "src/services/priceService.ts"
  - "server/{yahooAsk,stockQuotes,priceHistory,dividends,justetf,indexFunds,industries,crises,benchmarkHistory}.ts"
  - "tests/logic/{v31,v36,v49}.ts"
---
# Investissements : comptes, cours, performance, dividendes

- Page en onglets (`portfolio/tabs/*` : `InvestTabs`, `ScopePills` = un compte ou tous) : AccountView, OrderPanel + useOrderForm, History, Breakdowns, DcaSection, useLineEdits, NewAccountForm.
  `EnvelopesCard` → `AccountView` (« ‹ Tous les comptes »), `UpcomingDividends` (onglet Dividendes seulement : ne pas répéter dans un compte ce que montre un onglet), `DividendProjection` (vue globale), `RealizedCard`.
  Ne pas répéter un chiffre déjà à l'écran (demande d'Aubin, 28/12/2026) : cadre brun d'un compte sans courtier ni nombre de lignes, pas de « Plus grosse ligne », total des titres écrit une fois (pastilles), projection des dividendes repliée, « Déjà reçus » sur une ligne tant qu'il n'y a qu'une année, ETF qui se recoupent = une ligne de « Ce qui pèse le plus » (`OverlapLine`).
- Onglets : Mes comptes, Dividendes, Mon risque (Aubin, 02/01/2027 : l'onglet Performance faisait doublon). Son contenu utile est dans la carte repliée « Performance détaillée » (`PerformanceDetail`), sous les comptes, à côté de Frais.
- Mon risque et Dividendes s'ouvrent sur un cadre de couleur `tabs/TabBand.tsx` (un grand chiffre, puis des `HeroBox` ou un graphique), plus bas que `page-band`. Listes de noms de fonds : un nombre et un « ? » (`Help`, `onBand` sur le cadre), jamais un pavé. Recoupement : ETF d'actions seulement (`assetClass`) ; baisse du dollar : sans les fonds « Hedged » (`isHedged`). Crises : le montant porte sur les lignes comptées (`base`).
  Cadre brun : pas de pourcentage de performance depuis le premier ordre à côté de la plus-value (deux chiffres différents) ; la performance et le rendement sont expliqués dans « Performance détaillée ».
  Cartes de `Breakdowns` masquables une par une (`BREAKDOWN_LABELS`) ; Composition (seulement s'il y a autre chose que des actions et des liquidités) et Frais (`RealFees` + `FundCosts`) en `FoldCard` (`BREAKDOWN_BACK`), `small` : une demi-ligne même seules, toute la ligne une fois ouvertes (Aubin : les frais en « petit carré »). Frais : « payés » cette année et « par an » (gestion) jamais additionnés.
- Courtage des ETF chez BoursoBank : `freeEtfPurchase` (Amundi, dès 100 €, depuis le 05/10/2026, brochure des tarifs), case « ETF sans frais de courtage » dans l'ordre. Ne jamais modifier les anciens ordres tout seul.
- Renommer un compte : double-clic sur son nom (`EnvelopesCard`, titre d'`AccountView`). « Nouvel ordre » ne demande le compte que depuis l'action rapide du menu (`askAccount`).
- Test : `show_all_invest(pg)` (`seed.py`) affiche les cartes masquées au départ.
- Récap d'une vente (`SaleRecap.tsx`, calcul `saleRecap.ts`) : s'ouvre à l'enregistrement de la vente et au clic sur un nom de `RealizedCard`. Il compte les dividendes, `RealizedCard` non ; durée et ETF Monde absents pour une ligne « déjà détenue ».
- « Fermer ce compte » (`closeAccount.ts`, fenêtre `CloseAccount`, liste `ClosedAccounts` sous « Tes comptes ») : ventes, retrait et versements notés d'un coup, le compte garde ses opérations et reçoit `closed` (de quoi « Rouvrir »).
  Tout choix ou rappel de compte passe par `isOpen`, les calculs gardent les comptes fermés. Impôt estimé = `placementTax`. Tests : `tests/logic/v42.ts`, `tests/e2e/fermer_ui.py`.
- Positions calculées depuis `brokerOrders` (`positions.ts`). `portfolioRisk.ts`, `server/crises.ts`.
  « Et ton patrimoine entier ? » (`tabs/WholeCrisis`, calcul `wealthCrisis`, demande d'Aubin, 30/12/2026) : vrai temps de retour du MSCI World (`CRISES.back`), jamais une estimation avec un taux supposé, et dit comme celui d'un indice. Logement : Insee (`CRISES.homes`). Tests : `tests/logic/crise.ts`, `tests/e2e/crise_ui.py`.
- Actions rapides : renvoyées toutes les 100 ms jusqu'à ce que la page les prenne (`e.preventDefault()` dans chaque écouteur).

## Pays, secteurs, activités
- Page de tous les comptes : « Tes comptes » (carte `comptes`), puis Secteurs et Pays côte à côte (Aubin, 30/12/2026). Carte des pays : `LIGHT` en clair, `DARK` en sombre (celle du sombre reste comme elle est, quatre autres rendus refusés). Chaque compte montre son gain du jour (`dayGain`, « pas de cours du jour » plutôt qu'un faux 0 €) et son gain « Global » (mot d'Aubin), centrés sous leur nom. Un ordre choisi dans « Personnaliser » est respecté. Dans un compte : « Secteurs et pays » en une seule `FoldCard`, repliée ; le filtre des lignes ne change pas les secteurs.
- Double-clic sur un pays ou un secteur : ses titres dans la même bulle (`LinesBubble.tsx`), un ETF compté pour sa part.
- `exposure.ts` (presets d'indices/fonds par ISIN avec source et date, `note` = info, `caveat` = vrai doute « à vérifier »), `continents.ts`.
- Par priorité : collé à la main (`h.exposure`, `PasteBreakdown`) > indice du fonds (`fundIndex`, `src/indexFunds.ts` ; tous les secteurs GICS et pays, `server/indexFunds.ts`, pages SPDR de ssga.com, relu chaque semaine, jamais ses chiffres dans le dépôt) > fiche vérifiée (`INDEX_PRESETS`) > justETF (`h.fetched`, `server/justetf.ts` + `fundFetch.ts`, tous les 3 mois ; 4–5 premiers seulement).
  justETF classe les entreprises autrement que GICS (Technologie trop haute de 3 à 10 points, vérifié le 29/12/2026) : seulement en dernier recours, écrit « approximatif ». Reconnaître un indice par le nom : seul un mot d'enveloppe peut suivre (`END`), sinon « MSCI World Technology » passerait pour le World entier. `near` = indice proche, dit à l'écran.
  Noms traduits dans `fundNames.ts`. Liste des sources : `components/portfolio/FundSources.tsx` (sous la carte des pays). Test : `tests/logic/v51.ts`.
- Sous-secteurs des fonds (demande d'Aubin, 02/01/2027) : `fundActivities.ts` (`sectorDetail`, mêmes totaux que la vue Secteurs), `useIndexActivities.ts` (relu chaque semaine), `server/indexCompanies.ts` (listes d'entreprises de State Street, jamais dans le dépôt). Une bulle ouverte par double-clic se ferme quand la souris quitte la ligne et la bulle (`usePinClose.ts`, aussi sur la carte des pays).
  Chaque secteur du fonds est découpé comme le même secteur de son indice ; fonds ESG : `like` dans `INDEX_PRESETS`, écrit « estimé » (part mal rangée, mesurée le 02/01/2027 : émergents 5 %, USA 7 %, Europe 12 %, Japon 17 %). Obligations et fonds non cotés : dits comme tels, jamais de sous-secteur inventé. « Actions » seul garde sa liste avec le nom des entreprises. Tests : `v56.ts`, `sous_secteurs_ui.py`.
- Activités des actions : `industries.ts`, `useIndustries.ts` (clé `noobtrack-activites`), `server/industries.ts` (`/api/activites`), montrées par `SectorRing`. `wholePercents` (`format.ts`) : pourcentages entiers qui font toujours 100.

## Cours
- Variation du jour partagée : `useDaily.ts`. `previousDayClose` dans `server/stockQuotes.ts` = clôture de la veille, pas `chartPreviousClose` qui date d'avant les 5 jours ; si Yahoo ne l'a pas (barre sans clôture),
  `previousDayMissing` → barres horaires. Dev avec Yahoo : `NODE_USE_ENV_PROXY=1 npx vite …`.
- `fetchPricesBatch` : le vrai serveur répond avec le symbole, même pour une ligne connue par son ISIN (PER/AV). `noQuoteToday` : lignes sans cours du jour.
- Contrats lus par relevé (OCR tesseract.js, `contractStatement.ts`, `contractApply.ts`, fichiers OCR copiés par `scripts/copy-ocr.mjs`) : ETF à ISIN cotés automatiquement (`insurerQuotes.ts` : `isAutoQuoted`, `isManual`,
  garde-fou `plausible` ±25 %), PRU saisi `Holding.pruSaisi` (`portfolio/PruPrompt.tsx`, `setStatementPru`).
- SCPI : aucune chez Yahoo. Noms dans `src/scpi.ts` (un ISIN seulement s'il vient d'une liste officielle, jamais deviné), ajout à la main si elle manque. Valeur de la part = prix de retrait officiel (`scpi.json`, `scpiPrices.ts`, lu sur GitHub au lancement), relu chaque lundi par `scripts/scpi-prices.mjs` (`.github/workflows/scpi.yml`) sur les sites des sociétés de gestion ; `ownUnit` = valeur tapée, jamais remplacée. Un saut de plus de 25 % n'est pas appliqué (part divisée par dix). Lire le résumé du workflow (« À VOIR ») si un prix n'est plus relu. Machine fixée à `ubuntu-24.04` : un pdftotext plus récent change l'ordre des mots et perd les SCPI de Sofidy. Lancé sur une autre branche que main, le workflow lit sans rien enregistrer. Sites qui interdisent de reprendre leurs données, à ne pas lire : Corum, Praemia, BNP Paribas REIM, Novaxia, Urban Premium, Deltager ; un clic sur la ligne ouvre « Modifier la position ». Part à elle dans les barres (`mixKind`), absente de « Mes titres ». Ne pas copier les pages de Linxea (conditions, art. 9.3). Tests : `tests/logic/scpi.ts`, `scpi_es_ui.py`.
- Fonds d'un PER/AV : cotations `.IL` jamais prises (Yahoo les laisse figées des semaines), `KNOWN_LISTING` (`server/stockQuotes.ts`), repère `statementPrice` (relevé) même si la ligne a été modifiée (`manualPrice` effacé),
  `believableDay` (ETF : plus de 20 % dans la journée = faux).

- Cours passés (`lineCloses.ts`) : une carte appelle `watchLineCloses` (dernière courbe connue tout de suite, puis la nouvelle), un calcul ponctuel `fetchLineCloses` ; jamais `/api/benchmark-history` directement pour des lignes. Un titre lu il y a moins de 15 min n'est pas redemandé, et une seule fois pour toutes les cartes.
  Gardés dans le navigateur (`keptCloses.ts`, IndexedDB `noobitracker-cours`, chiffrés avec la clé des données car ils disent quels titres sont détenus), jamais dans `donnees` ni dans les copies. Lus à l'ouverture de l'appli (`useWarmCloses`). `OldCloses` écrit leur jour s'ils datent d'avant aujourd'hui. Test : `tests/e2e/cours_ui.py`.
  Fiche d'un titre et dividendes, même principe : `watchCandles` (`priceStats.ts`) et `watchDividendHistory` (`dividendStats.ts`) pour ce qui s'affiche ; `fetchDividendHistory` seulement quand il faut des données à jour (dividendes à ajouter, divisions). Une partie par titre (`readPart`, `writePart`, 60 au plus, un mois). Test : `tests/e2e/fiches_gardees_ui.py`.
- `server/yahooAsk.ts` (`askYahoo`) : toute lecture d'un graphique de Yahoo passe par lui. Mesuré chez Aubin : un titre seul 0,1 s, mais demandés ensemble un ou deux restent bloqués 4 à 10 s ; donc 4 à la fois et relance après 1,2 s. Test `tests/logic/v49.ts`.

## Gain et performance
- PER ou assurance vie lu sur relevé : `contractPerf.ts` (`curveOrders`, `curveOf`) = parts du relevé × cours des fonds cotés, recalé à chaque relevé ; rien avant le premier. Aucun fonds coté : pas de courbe, et c'est dit. Tests : `tests/logic/contrat-courbe.ts`, `tests/e2e/comptes_ui.py`.
- `trackingStart(rows, pf)` (`netWorthPeriod.ts`) : la courbe et le gain partent après les jours de saisie (dernier saut > 10 % du 1er mois) ; ne prend pas une chute des marchés pour une saisie. Gain du mois hors versements : `gainThisMonth`.
- `settled(rows, pf)` : les jours lus par la Vue d'ensemble et le Bilan. Un bien, un objet, un crédit ou une épargne salariale saisi, corrigé ou effacé le 1er mois est compté depuis le premier jour (jours enregistrés jamais modifiés), les autres sauts coupent la courbe comme `trackingStart`.
- Courbe d'un montant (patrimoine, Épargne, « Évolution détaillée ») : toujours `AmountCurve.tsx` + `curveScale.ts` : échelle en euros, un point par relevé jusqu'à 31, plus haut et plus bas nommés (sauf Vue d'ensemble, `noExtremes`), jamais de ligne arrondie.
  Au moins 0,2 % du montant de bas en haut, pour que quelques euros ne fassent pas une pente.
- Barres de montants par mois (Budget, Épargne salariale) : échelle à gauche par `barScale` (`curveScale.ts`), départ à zéro. Un `YAxis hide` n'est permis que si chaque barre porte son montant.
- `investGain` additionne jour par jour ; garde toute variation, même forte, tant que rien n'a été saisi (`isMarket` : versements notés déduits, une ligne saisie ne peut pas faire perdre plus que son coût) ;
  un compte ou une ligne supprimé sans vente n'est jamais une baisse des marchés ; comptes vidés = un jour enregistré à 0 ;
  écarte un saut invraisemblable dû à une saisie (ligne ajoutée avec sa plus-value déjà acquise).
- `dailyPerformance` : base du jour = valeur de la veille + achats du jour, sans retirer les ventes (une vente, ou un aller-retour dans la journée, ne change pas le pourcentage). Courbe en € = quantités réellement détenues (`invested`).
  Une durée plus longue que l'historique compte le premier jour, dans la bande comme dans « Performance détaillée ». Test `tests/logic/v36.ts`.
- `returnRate.ts` : rendement annuel ; `dividendsOf` = dividendes dans les courbes, au jour de détachement s'il est connu (`dailyPerformance({ dividends })`). `perGain` (`todos.ts`).
  Comparaison à des ETF en euros qui réinvestissent (`BENCHMARKS` de `YearlyPerformance.tsx`, `old` = ancien indice enregistré). Tests : `tests/logic/v31.ts`.
- Courbes : `timeAxis` + `t: dayMs(date)` (jours à leur vraie distance), durée `1w`, graduations `niceTicks`, dates `src/chartDates.ts` (`axisDate` jour/mois si ≤ 92 j, `monthTicks`, `periodWords` « depuis le … ») ;
  `PeriodButtons` + `openPeriod` : les mêmes cinq durées sur Vue d'ensemble, Épargne et Investissements, celles que l'historique ne couvre pas encore sont grisées.
- Bande d'Investissements (tous les comptes ou un seul) : pas de MSCI World, la comparaison est dans « Performance détaillée ». Depuis le premier achat, la courbe part de 0 la veille (le premier jour compte l'écart entre prix payé et clôture).
- Épargne : un point par mois (`monthlyCurve`) sur 1 an et Tout, chaque mouvement à son jour sur les durées plus courtes.

## Dividendes
- Un dividende est noté dans la devise de son compte : toujours passer par `dividendEur` (`returnRate.ts`) pour l'additionner.
- `analysis/DividendSheet`, calculs `dividendStats.ts` (historique 10 ans via `/api/dividends`) et `dividendProjection.ts` ; `dividendsAuto.ts`. Projection 3 scénarios : `ProjectionScenarios.tsx`.
- `server/dividendFixes.ts` : montants faux chez Yahoo, chacun vérifié dans un communiqué de l’entreprise. Une ligne ne sert que tant que Yahoo donne le mauvais montant. Même fichier, `MISSING_DIVIDENDS` : versements que Yahoo oublie, ajoutés seulement s’il n’a rien à 25 jours près. `newDividends` ne repropose pas un dividende dont la date a bougé de 5 jours ou moins. Jamais de correction devinée : une vraie baisse (2020) ressemble à une erreur.
- `portfolio/DividendProjection.tsx` (clé `projection-dividendes-v2`, 10/20/30 ans, `byYear` de `projectDividends`) suit `assumptions(state).rates` ; en euros d'aujourd'hui (`realRate`, hausse des prix d'Avenir), les ajouts la suivent.
