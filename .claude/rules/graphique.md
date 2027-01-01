---
paths:
  - "src/titleChart/**"
  - "src/components/analysis/chart/**"
  - "src/components/analysis/{PriceChart,TodayList}.tsx"
  - "src/components/analysis/{chartFigures,shapeFigures}.ts"
  - "src/components/resources/TitleChart.tsx"
  - "src/{chartPatterns,chartShapes,chartSignals,chartTrends,maSupports,zonePick,zoneWeights,longTerm}.ts"
  - "server/priceHistory.ts"
  - "tests/logic/graphique.ts"
  - "tests/e2e/graphique_ui.py"
---
# Graphique des titres

- `lightweight-charts` (logo et lien TradingView à garder). `PriceChart` = tendances CT/MT/LT et `analysis/chart/TitleChart` (à la demande) ; `sheet` = dans une fiche : le graphique remplit la fenêtre, `chart/ChartAside` à droite, `below` dessous ; ailleurs, tuiles au-dessus.
  React dessine tuiles, outils, menus (`components/analysis/chart/*`), le reste est dans `src/titleChart/` : `engine.ts` (classe `TitleEngine`), `paintZones`/`paintDrawn` (dessin sur canvas), `pointer.ts` (outils),
  `zones.ts` + `reading.ts` (zones et canal calculés sur les mois), `videoZones.ts`, `backtest.ts`, `store.ts` (tracés et alertes par titre, clé `noobtrack-traces`), `settings.ts` (clé `noobtrack-fiche-graphique`).
- Bougies 1H 1J 1S 1M (`/api/historique` ranges `heures` et `jours`), cours non ajustés des dividendes, échelle linéaire ; moyennes M10 M30 M200 (en nombre de bougies, comptées sur l'unité affichée), pas de menu Affichage ; dans une fiche, elles sont derrière un seul bouton « Moyennes » (`MeansMenu`) et la légende est dans le « ? » de la note du bas.
- Épaisseur : `TitleEngine.thicken`, `lig.e` (bandes), `Drawn.w` (droites). Droite et canal tracés à la main (`grips.ts`) : ronds aux bouts = incliner (sur les deux lignes du canal), carrés au milieu de ce qui est à l'écran = largeur (`Drawn.off`, l'autre ligne ne bouge pas), ligne = déplacer ; « Largeur du canal » dans `ChartBar` (`TitleEngine.widen`). Couleur d'une zone ou d'une bande (`zoneInk.ts`, `ZoneEdits.col`) : bleu sous le cours, rouge au-dessus, sauf couleur choisie dans `ChartBar` (« Auto » la rend) ; elle ne change ni les prix ni l'onglet « Prix » (`edited` l'ignore). Bouton Volume (barres vertes ou rouges comme leur bougie, Aubin, 28/12/2026) ; bouton RSI (`rsiPane.ts`, 10 bougies de l'unité affichée, éteint au départ) ; dans une fiche (`rsiDays`), toujours là, en bande fine, sans bouton (Aubin, 28/12/2026).
- Graphique agrandi dans `TitleChart` : Échap le quitte avant la fiche.
- `server/priceHistory.ts` : `missingDays`/`fillDays`, séances absentes des bougies quotidiennes de Yahoo refaites avec les heures.
- Tests : `tests/e2e/graphique_ui.py [largeur hauteur]`, logique : `tests/logic/graphique.ts`.

## Zones et canal
- `excess.ts` : une mèche d'excès (> 10 % sous le corps, 2× la mèche habituelle, seule dans son trimestre) ne porte pas un support. `offExcess` laisse en place une zone tenue par un ancien sommet.
- `channelTop` ne trace un haut de canal que s'il y a deux refus séparés depuis le départ de la bande (retour dans la moitié basse entre les deux, 15 mois : 18 cachait celui d’Interparfums, sommets de janvier 2022 et avril 2023) : l'auteur n'en trace pas sur Neurones (sommets 2024 et 2025 = un seul).
- Supports éloignés de plus de 30 % : `autoZones` met dans le trou un ancien grand sommet franchi (`oldTops`), sinon une zone calculée. « Facile » = les 3 soutiens les plus proches (Aubin, 28/12/2026 : « trop de zones »), « Complet » = ceux-là et les autres, 6 zones au plus. `tighten` : une zone plus large que 8 % est resserrée là où le cours s'est le plus retourné, zone d'origine au survol ; onglet « Prix » et « Les deux » gardent la zone entière (`whole`). « puis −26 % » (`Tile.drop`) = recul d'un support au suivant. Un ancien sommet ne tient guère mieux qu'un prix au hasard (77 % de rebonds contre 76, 460 cas) : un repère, pas une preuve.
- `lastHigh` = dernier grand sommet en résistance (sous le corps si d'autres sommets ont buté là), pas s'il se confond avec le haut du canal.
- Zones des vidéos `videoZones.ts` : prix relevés dans les vidéos publiques, toujours avec leur date, jamais ceux des vidéos réservées aux abonnés (dépôt public) ; clôture d'un mois sous la zone = « cassée depuis la vidéo ».
  Prix comptés en actions du jour `CHECKED` ; un split ou des actions gratuites donnés après sont appliqués tout seuls (`drawingOf`, `useSplits.ts`). Nouvelle vidéo : relever les prix tels quels, sauf s'il y a eu un split entre sa date et `CHECKED`.
- Anciens plafonds (`ceilings.ts`, Aubin, 30/12/2026) : anciens grands sommets et planchers cassés au-dessus du cours ; Facile = le plus proche, l'ancien plancher aux plus gros rebonds (3 au moins, bougies d'une semaine) et le plus haut sommet (« la cible lointaine », Aubin), Complet = 5. Sur un titre vu par Tino, toute zone calculée est écrite « appli ».
- ETF, fonds, or et argent (`fundZones.ts`, `ChartInput.fund`, `readsAsFund`) : supports à part (Aubin, 30/12/2026) : creux le plus bas des 3 semaines de chaque côté, jamais cassé depuis en clôture de semaine, 1,5 à 5 % d'épaisseur, 3 plus proches en Facile, 6 zones au plus en Complet. Aucun creux tenu : lecture des actions.
  Repère, pas preuve : depuis 2006, 57 % de rebonds sur 40 ETF larges contre 58 % pour un prix décalé.
- Droite d'une vidéo (`line`) : la noter depuis son premier contact visible à l'écran, dézoomer (EssilorLuxottica était notée depuis 2020 alors que Tino la pose sur 2009 et 2020).
- Bouton Contacts (`marks` dans `paintZones.ts`) : flèche rouge = repoussé, flèche bleue = rebond, en semaines et en mois. Pas d'ovales (Aubin, 28/12/2026).
- Stylo (`Drawn.ink`, `thin` dans `pointer.ts`) : trait à main levée, noir au départ, gardé avec les autres tracés.
- Comment Tino fait ses zones (348 zones) : bougies en mois ; un prix touché plusieurs fois (63 %, contre 51 % au hasard), souvent un ancien plafond devenu plancher (39 % contre 29 %) ; bords sur les mèches et les corps ; épaisseur médiane 11 %. Ses vieux cours peuvent oublier des actions gratuites (Interparfums) : replacer la zone sur les bougies qu'elle touche chez lui.
  `BANDS` = droites de Tino ; un support cassé de 5 % en clôture mensuelle depuis la vidéo disparaît (`standing`).
- Titre sans vidéo : `reading.ts` montre les 3 meilleures zones calculées sous le cours (`TitleData.floors`) ; « support le plus proche » ajouté seulement en Complet ou s'il y a une vidéo.
- `compare.ts` (`Whose` dans les réglages du graphique : tracés de Tino, de l'appli, ou les deux ; `aloneData` = le titre lu sans les vidéos).
- « Vue par Tino le … » (action) ou « Vu par Tradosaure le … » (ETF) dans la fiche : `lastSeen.ts` (vidéos publiques et `resumes.json`, rien après 2 mois ; choix d'Aubin : discret, pas de carte ni de critères). ETF : même titre, ou même indice (`index` dans `resumes.json`, comparé au nom sans l'émetteur ; une variante ESG, couverte ou à levier ne correspond pas), dit au survol.
- Mesures : sur 19 graphiques de Tino arrivés après l'apprentissage, 25 de ses 37 zones retrouvées au lieu de 21 (mais ils ont servi à choisir ce réglage) ; 163 au lieu de 158 sur 222 pour les anciens.

## Figures, signaux, supports sur moyenne
- Bouton « Signaux » (`FigureCards`, choix d'Aubin du 31/12/2026) : en carte, seulement ce qui fait mieux que le hasard (`beatsChance`, contacts M100 / M200 en semaines) ; les autres figures en liste avec leur résultat sur 57 actions, une seule dessinée, au clic (`TitleEngine.picked`).
- `chartPatterns.ts` (`levels`, `channel` r² ≥ 0,6, `doubles`, `maCross`, `recordGap`, `watchSignals`, zones en bandes `Level.lo/hi`, `otherZones`, `toWeekly`), textes `analysis/chartFigures.ts`.
  `chartTrends.ts` (`trendLines` en log, `trends` CT/MT/LT).
- `chartShapes.ts` (triangle/biseau, headShoulders, cupHandle, flag, consolidation, compression) et `chartSignals.ts` (divergence RSI 10, pullBack, gaps sur high/low quotidiens) ; textes `analysis/shapeFigures.ts`.
  Seuils réglés sur marches aléatoires.
- `maSupports.ts` (`bounces` : arrivée d'au-dessus à ±3 %, rebond +8 % (+6 % pour la 200 j) sans clôture −3 % ; ≥ 3 rebonds (5 pour la 200 j) et ≥ 3× les cassures ; ~10 % de faux positifs sur marches aléatoires), `Figure.ma`.
  MM50 mensuelle sur tout l'historique (`maSupports(daily, monthly)`, `PriceChart` et `TodayList` lisent `max`) : touche sur le plus bas du mois (±5 %, clôture ≥ −10 %), rebond +20 % en 12 mois, 6 mois au-dessus avant ;
  vérifié sur NVDA (2014, 2019, 2022). `touchNow`.
- `contacts` / `openContacts` : retour sur la M100 ou la M200 en semaines après 10 semaines au-dessus (116 actions, 20 ans : 66 % de rebonds contre 59 et 58 ; M10, M30 et M50 : pas mieux que le hasard, non ajoutées).
