---
paths:
  - "src/components/{Market,DailyRecap,RecapRow,Agenda,Sectors}.tsx"
  - "src/components/{market,agenda,sectors}/**"
  - "src/components/dashboard/BriefCard.tsx"
  - "src/{recap,recapText,newsKind,weekSummary,brief,marketDays,dayGain,agenda,agendaCompanies,sectorMoves,breadth,sectorFunds,sectorRotation,subSectors}.ts"
  - "src/{useWeek,useIndices,useSeen,useAgenda,useSectors,useBreadth,useSubSectors,useDayMoves}.ts"
  - "server/{market,agenda,commodities,futuresContract,sectorValues,sectorBreadth,scores}.ts"
  - "{agenda,actualite}.json"
  - "tests/logic/v29.ts"
  - "tests/e2e/{agenda,leger}_ui.py"
---
# Marché, Secteurs, Agenda

- « Marché » = onglets Jour / Semaine / Agenda (`market/MarketHead`, `TabId` `market`, `marketWeek`, `agenda` ; le menu ouvre toujours « Jour », demande d'Aubin, 02/01/2027 ; un lien ouvre l'onglet voulu).
  Bandeaux `market/SessionBand` (`BAND_CLASS`) et `WeekBand`. Tests : `page_marche(pg, onglet)` dans `seed.py`, `tests/e2e/leger_ui.py`.
- Récap du jour : `components/DailyRecap.tsx` + `recap.ts` (variation de la séance, comparaison à l'indice, ambiance par le VIX), mode `page` (« La séance », toutes les lignes, relu au rythme choisi dans Réglages › Général, 30 min de base).
  Serveur `server/market.ts` (`/api/marche` indices, `/api/actus` titres Google Actualités FR + Yahoo ; synthèse sans IA : `newsKind.ts` + `explainLine`). Indices partagés `useIndices.ts`.
  Gain du jour : `dayGain.ts` (`gainByName` pour « Ta journée ») ; variation du jour : voir `investissements.md`. « nouveau » lu : `useSeen.ts`.
- Semaine = depuis la clôture du vendredi d'avant (`useWeek`, `changeSinceMonday`), aussi pour « 1S » de Secteurs (`startOf`). « La semaine » `market/WeekSummary.tsx` + `weekSummary.ts`
  (gain via `investGain` si un jour noté ~7 j avant, sinon estimation sur les lignes). `VideoWeek` dans Marché de la semaine.
- Indices du cadre brun, au choix (`noobtrack-indices`, Jour et Semaine ensemble) : liste `src/marketIndices.ts` (lue aussi par le serveur, `/api/marche { ids }`), choix et cases `market/BandIndices.tsx`. Un clic (Jour, Semaine, ou un nom de « La tendance des indices ») ouvre `market/IndexSheet` : graphique de la fiche d’un titre, « Pourquoi il bouge » à droite, ‹ › d’un indice à l’autre (demande d’Aubin, 30/12/2026). Test `indices_ui.py`.
  Ajouter un indice : vérifier d’abord que Yahoo le donne. L’actualité écrite n’explique que les indices de départ ; pour les autres, la fiche de l’indice cherche les articles du jour.
- `market/MarketSheet` = fiche de ce qui n’est pas un titre (indice, matière première) : graphique, 52 semaines, tendances. Un clic sur une matière l’ouvre (demande d’Aubin, 30/12/2026), sur la suite des contrats `=F` : Yahoo oublie environ un mois sur neuf dans leurs bougies d’un mois et n’a pas les jours du cacao → `server/futuresHistory.ts` refait les mois avec les jours, les jours avec les heures.
- Matières premières `market/Commodities.tsx` + `/api/matieres` (`server/commodities.ts`, contrats Yahoo `=F`, prix tels que Yahoo les cote). Variation du jour : celle de Yahoo (`futuresChange`), pas les barres `=F`, qui sautent d’un contrat à l’autre ; si Yahoo ne la donne pas : « — », jamais un calcul de secours ; semaine : le contrat coté, retrouvé par `server/futuresContract.ts` (sinon « — »).
- Jour : l’actualité (`tall`, deux lignes) à gauche, « Matières premières » puis « Tes lignes » empilées à droite (une ligne sans raison trouvée = nom et chiffre), « La tendance des indices » repliée en bas. Semaine : « Matières premières » et « Tes lignes » côte à côte. Partout, la largeur choisie dans « Personnaliser » passe avant.
- « Ta journée » et « À venir et à faire » : `brief.ts` + `dashboard/BriefCard` ; alertes d’abord (pastille orange), puis les dates de la plus proche à la plus lointaine. `marketDays.ts` = jours fermés d'Euronext, relevés pour 2026 et 2027 : ajouter 2028 fin 2027.
- Actualité du matin (vers 10 h) et du soir (vers 22 h 45), tous les jours : `actualite.json` (racine), lu sur GitHub `main` par `/api/actualite` (`server/scores.ts`) : pousser ce seul fichier met l'appli à jour. `market/DayNewsCard.tsx` (Marché du jour).
  Seulement nos phrases et les liens des sources. Relue toutes les 15 min, page ouverte (`useScores.ts`) ; `heure` facultatif. `autre` = l'édition d'avant (le matin à côté du soir, ou le soir de la veille), facultative : deux boutons, ouverte sur la plus récente (demande d'Aubin, 02/01/2027).
  Un matin sans nouveauté a `jour` vide et le dit dans son titre, après vérification. Rien d'écrit aujourd'hui : `newsNote` dit seulement ça, jamais « rien de nouveau ».

## Secteurs
- Page `sectors`, `components/Sectors.tsx` + `components/sectors/*` : une période pour toute la page (1S 1M 3M 6M 1A, `SECTOR_PERIODS`), comparée à la même durée juste avant (`sectorMoves.ts` : `sectorGap` → repart /
  toujours devant / décroche / toujours derrière / pas net si l'écart est trop petit ou change de signe en décalant le début). 11 fonds SPDR par zone (`sectorFunds.ts` : `SECTOR_FUNDS`, textes,
  `USUAL` = médianes 2014-2026 de Damodaran, `FALLS`).
- « Cher ou pas » `verdictOf` : PER et prix/valeur comptable face au marché, contre `USUAL`. Valorisations du jour `server/sectorValues.ts` (`/api/secteurs-valeur`, pages ssga.com, 1 fois par jour, `useSectors.ts`) :
  leurs conditions interdisent de recopier les chiffres → ne jamais en mettre dans le dépôt.
- Onglet « Grands secteurs » (choix d'Aubin, « Les barres ») : un dessin, pas de tableau. `SectorRace` (barres autour du marché, pâles si « pas net »), clic → `SectorFocus` (phrase, courbe, un point par action, qui porte ou freine, prix, 5 périodes).
- Actions en hausse, États-Unis seulement (pas de source vérifiée pour l'Europe) : `server/sectorBreadth.ts` (`/api/secteurs-largeur` : listes d'entreprises des fonds SPDR lues chez ssga.com, 1 jour en mémoire ; cours Yahoo `v7/finance/spark`,
  20 titres au plus par demande, 30 min), calcul et phrase `breadth.ts`, `useBreadth.ts`, test `v45.ts`. Sans réponse, le bandeau montre « Moins chers / Plus chers ». Jamais les listes ni les poids de State Street dans le dépôt.
- Sous-secteurs : `subSectors.ts` (`SUBS` : un fonds s'il suit le thème seul, sinon un panier de grandes entreprises à poids égal, en euros ; `subSeries`), lus après les grands secteurs (`useSubSectors.ts`).
  Carte `BigMoves` (5 devant, 5 derrière) et onglet « Tout le détail » : `AllSectors`, puis carte des rotations, fiche complète et tableau des 11 grands secteurs (choix d'Aubin : rien à déplier).
  Un cours manquant dans un panier = pas de chiffre. Pas de « cher ou pas » par sous-secteur (aucune source).
- Pas de carte de secteurs dans Marché (choix d'Aubin, 28/12/2026) : la page Secteurs suffit.
- « Aujourd’hui » dans Secteurs (`'1J'`, `useDayMoves.ts`, demandé le 28/12/2026) : variation de chaque cotation, hors `SECTOR_PERIODS` (pas de période d’avant) ; mêmes cartes, courbe de la semaine, ni carte des rotations ni tableau.

## Agenda
- `components/Agenda.tsx` + `components/agenda/*`, calcul `agenda.ts`, `useAgenda.ts`. Taux, inflation et emploi = `agenda.json` (racine, dates des calendriers officiels, heures de Paris), lu sur GitHub `main` par `/api/agenda` :
  pousser ce seul fichier (monter `updated`) met l'appli à jour sans nouvelle version. Dates 2028 à ajouter fin 2027.
- `agenda.json` › `results` : dates lues sur le site de l'entreprise, prioritaires sur Yahoo, jamais sur un calendrier tiers (dates estimées ou fausses). Yahoo n'a jamais de date pour LVMH ni Roche.
- Résultats : calendrier Yahoo `calendar-events?tickersFilter=` (sans crumb, 200 jours, estimations écartées), lu 2 fois par jour, clé `noobtrack-agenda`. Géants suivis : `agendaCompanies.ts`.
- `agenda/OwnResults.tsx` (« Résultats de tes titres », les 4 prochaines dates, puis « Voir les N autres » avec les titres sans date ; seul endroit qui dit « Date pas encore trouvée ») ; `bySector(events)` écarte les secteurs sans date.
  Tests : `tests/logic/v29.ts`, `tests/e2e/agenda_ui.py`.
- Noms des secteurs : les mêmes partout, ceux d’Investissements (Technologie, Conso. cyclique, Conso. de base). `SECTORS[…].short` ; ceux de `scores.json` sont traduits à la lecture (`SECTOR_NAME`, `scores.ts`).
