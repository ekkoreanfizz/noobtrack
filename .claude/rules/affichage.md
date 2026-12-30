---
paths:
  - "src/components/{Dashboard,DashboardLayout,CustomBlocks,CustomCards,CustomPanel,FoldCard,HiddenCards,ErrorBoundary,Sidebar,ZoomControl,PageTabs,Amount,Loading,Unfold,Toast,InPlace,GlideBox,SaveButton,ui}.tsx"
  - "src/components/dashboard/**"
  - "src/components/**/*Hero.tsx"
  - "src/components/**/*Band.tsx"
  - "src/{motion,slidingMark,savedMark,uiZoom,useSoftExit,useGlide}.ts"
  - "src/{theme,App}.tsx"
  - "src/index.css"
  - "tailwind.config.js"
  - "tests/e2e/{cacher,perso,anim,hauteurs,debordements,zoom}_ui.py"
---
# Affichage

## Style et bandeaux
- Bandeau `rgb(var(--band-0..3))` + `--band-side` (menu) dans `index.css`, suivant la couleur (`.accent-*`, couleur libre calculée dans `theme.tsx`) ; cartes `DASH_FRAME` (et `.card`), boutons `.btn` arrondis,
  fenêtres `Modal` à en-tête coloré. PC seulement, pas de version téléphone. Bandeau d'accueil : `dashboard/DashHero`.
- Menu : « Vue d'ensemble » seule dans son cadre, sans titre, au-dessus de Patrimoine, Investir et Suivi (demande d'Aubin, 30/12/2026).
- Tout grand cadre de haut de page porte `page-band` (hauteur commune dans `index.css`, dès 1024 px), ses cases portent `band-foot` (posées en bas), sa colonne est en `flex flex-col` et son graphique en `flex-1`.
  Contrôlé par `tests/e2e/hauteurs_ui.py`.
- Classe `.amount-boxes` (`index.css`) pour toute rangée de cases avec des montants. Test `debordements_ui.py` (détecteur `debords.py`).

- Style de toute l'appli (validé le 28/12/2026) : gras (`font-semibold`) pour les grands montants, les titres de carte et les totaux seulement, `font-medium` ailleurs ; espaces 4, 8, 12, 16, 24 px (24 entre les blocs et dans les cartes, 16 entre les cartes d'une rangée) ;
  titre de carte toujours en `text-[15px] font-semibold`, boutons à côté du titre de page en `py-1.5 text-[13px]` (sinon le titre descend) ;
  pas de trait sous un titre de carte, icônes sans carré de couleur, pas de « · » dans les titres. Vue d'ensemble : un montant donné par une carte n'est pas répété dans le bandeau (`CARDS`, `DashHero`).

## Fenêtres (règle validée par Aubin le 27/12/2026)
- Petit détail (mouvements, historique, dividendes reçus, ventes d'un compte fermé) : dans la page, sous ce qu'on a cliqué, avec `InPlace` (pleine largeur dans une grille : `order`). Liquidités : `portfolio/CashForm`, dans la case même.
- Tout ce qui se remplit ou se compare : `<Modal side>`, panneau à droite, page nette et qui défile encore ; un clic sur la page ferme, sauf si quelque chose a été saisi.
- Au centre avec un fond flou (`Modal` sans `side`) : supprimer, tout effacer, restaurer, fermer un compte, mot de passe, vidéo.
- Fiche d'un titre (`Modal page`, demande d'Aubin, 28/12/2026) : une page à côté du menu, sans flou, bouton « Retour » en haut à gauche ; un clic dans le menu la quitte.
- Boutons du bas : classe `win-foot` (toujours visibles quand le contenu défile), enfant direct du bloc qui remplit la fenêtre.

## Bulles au survol
- `ChartTip` (titre, montant), puis `TipLines` dans `total` quand le montant a une origine : le plus gros d'abord, 5 lignes au plus, « et N autres ». Ne pas répéter seulement le chiffre déjà affiché. Test `bulles_ui.py`.

## Tenir dans la fenêtre
- Vue d'ensemble (rendu choisi par Aubin le 28/12/2026) : cadre brun qui prend la hauteur restante (`.dash-band` juste après `.dash-head`, `index.css` ; hauteur commune s'il y a une alerte ou les premiers pas), montants dans une seule carte (`.dash-tiles`), puis « Ta journée » et « À venir et à faire » (`BriefCard`, hauteur réservée : rien ne saute à l'arrivée des cours). Fenêtre haute (`useTallWindow`, 1100 px une fois le zoom compté, plus de 3 titres ; choix d'Aubin, 30/12/2026) : cadre moins haut (`.dash-tall`), « Ta journée » avec les 8 titres qui ont le plus compté, les autres sous « Afficher plus » (noms d'ETF des relevés raccourcis par `fundName.ts`), et 4 lignes à faire. Si leur hauteur change, revoir les `32.75rem` et les `37.5rem`. Contrôlé par `hauteurs_ui.py`.
- Vue d'ensemble (3 lignes à faire, ou 4 en fenêtre haute) et Épargne (3 livrets par rangée, réserve dessous) tiennent sans défiler dans la fenêtre d'Aubin (1917 × 1009) : contenu fini avant 877 px à zoom 1 (Playwright : 2396 × 1261, `device_scale_factor` 0,8).

## Zoom
- « + Ajouter un livret, un compte, un plan, un objet, un crédit, un bien » : toujours en `btn-primary`, jamais en pointillé (choix d'Aubin, 30/12/2026).
- Largeur de toutes les pages : `max-w-page` (`tailwind.config.js`, 2000 px : sa fenêtre fait 2535 × 1383, menu à 80 %), jamais une largeur écrite dans une page. Au-delà de 1800 px de fenêtre (`min-[1800px]:`), les cartes passent côte à côte (Fiscalité, Avenir, Bilan « Année », Agenda, Entreprises notées, détail des Secteurs) : vérifier aussi à 1440 px.
- Pages resserrées : deux cartes par ligne dès que leur contenu tient sur une demi-ligne (Budget : cartes repliées `FoldCard half`, qui reprennent toute la ligne une fois ouvertes ; Bilan : `PAIR` ; Fiscalité : foyer et « Avant le 31 décembre »). Une carte seule reprend toute la ligne. Trois crédits : trois colonnes.
- Zoom automatique de toute l'appli `src/uiZoom.ts` (`uiZoomFor(w,h)` = largeur/1440 bornée par hauteur/820, 0,8–1,4 ; `zoom` + `--ui-zoom` sur <html>) : hauteurs en vh → `calc(Nvh/var(--ui-zoom,1))`,
  positions écran (getBoundingClientRect, clientX) → diviser par `currentUiZoom()` (RowMenu, ExposureMap).
- `ZoomControl` (en bas de `Sidebar`), 70 à 130 % **du zoom automatique** (`setUserZoom`, clé `noobtrack-zoom`) ; test `tests/e2e/zoom_ui.py [largeur hauteur]`.
- Dessin SVG avec des textes : le dessiner à la largeur réelle de sa carte (`useWidth`), jamais un `viewBox` fixe étiré à 100 % (les textes suivraient la carte, pas le zoom). Les onglets de la fiche d'un titre ont la largeur des pages (`max-w-page`).

## « Personnaliser »
- Colonne à côté de la page (`CustomPanel` : lignes à glisser, interrupteurs, Annuler, Ordre d'origine), même composant `CustomCards` pour Vue d'ensemble, Marché et Mes comptes ; `html[data-perso]` réserve la place.
  `components/CustomBlocks.tsx` (`useCustomPage(clé)`), clés `noobtrack-invest-layout`, `noobtrack-marche-layout` et `noobtrack-marche-semaine-layout`. Largeur des cartes : `widthsOf` (`DashboardLayout`) et `linesOf` (`CustomCards`).
- Vue d'ensemble : dispositions migrées une fois (`v:`, `EXTRA_190` = cartes en plus masquées). `FoldCard` = carte repliée sur une ligne (clé `noobtrack-cartes-ouvertes`).
- `ErrorBoundary` : par carte dans `CustomBlocks` et `DashboardLayout`, par page dans `App`, par onglet dans la fiche.
- Tests : `tests/e2e/perso_ui.py` ; `show_all_dash(pg)` et `show_all_invest(pg)` (`seed.py`) affichent les cartes masquées.

## Mouvements (~¼ s, rien d'autre)
- `src/motion.ts` (rien si Windows est réglé sans animations), entrée de page `.page-in`, `FoldCard` déplié en hauteur, `Unfold`, fermeture douce `useSoftExit.ts` (copie figée de l'élément ; `Modal`, `Toast`),
  marque qui glisse `slidingMark.ts` (un seul écouteur, lancé dans `App`), `useGlide.ts` + `GlideBox` (lignes marquées `data-glide`), `useSlideIn`, `swap` (un contenu en remplace un autre dans le même cadre : écran de verrouillage).
- `Loading` (formes grises, à la place des « Lecture… » dans les cartes), `Amount` (ancien → nouveau montant ; jamais depuis zéro ; aussi sur les cartes de la Vue d'ensemble). Classe `.press` : une carte ou un bouton s'enfonce à peine sous le clic. Pas de courbe redessinée ni d'effet au défilement.
- `savedMark.ts` (« Enregistré » là où était un bouton « Enregistrer… » qui a fermé sa fenêtre, muet si un message apparaît), `SaveButton` (confirme sur place). Test : `tests/e2e/anim_ui.py`.
