---
paths:
  - "src/components/{RealEstate,LoanSchedule,Credits,Valuables}.tsx"
  - "src/components/{realestate,credits,valuables}/**"
  - "src/{realEstate,loanChange,loans,prepay,valuables,shelves}.ts"
  - "src/import/**"
  - "tests/logic/{v38,v39}.ts"
  - "tests/e2e/{immo,valuables,credits}_ui.py"
---
# Immobilier, Crédits, Objets de valeur

- Un seul bien, crédit ou plan : il prend toute la largeur (dessin à côté du détail, carte en deux colonnes), jamais une demi-page vide.
- Un seul crédit (`credits/AloneLoan`, choix d'Aubin, 30/12/2026) : part remboursée et partage de la prochaine mensualité dans le cadre, intérêts et assurance encore à payer (`toCome`) et trois outils en boutons dans la carte. Dès deux crédits : l'ancienne présentation.
- Immobilier : `realestate/*` (`House` = dessin rempli à la part possédée, `AssetTile`, `AssetDetail`, `AddProperty` en 3 étapes, `PropertyForm`), bandeau `RealEstateHero`. Le détail du prêt (échéancier, « Mon prêt change », retour en arrière, anciens taux) est seulement dans Crédits ; Immobilier garde « Reste … à … %, jusqu'en … » et « Voir le crédit ».
- Changement de prêt `loanChange.ts` (`compareLoans`, `changeLoan`, `undoLoanChange`) + `LoanChangeWindow` : les anciens prêts vont dans `asset.pastLoans` (`PastLoan`), `loanSchedule` enchaîne toutes les périodes,
  `loanExpenses(state, 'AAAA-MM')` = mensualité du mois voulu. Pénalités préremplies au maximum légal, garantie et dossier laissés vides. `ROUNDING` : le reste d'arrondi part avec la dernière mensualité.
- Page `Credits` (`loans.ts`, `AppState.loans`, hors biens immobiliers ; `wealth.otherDebt` retiré du patrimoine, poste `loans` négatif dans l'historique, `loanExpenses` dans le budget).
- `prepay.ts` + `credits/PrepayWindow` : remboursement anticipé, mensualité inchangée, `breakEven` = rendement à battre, frais = maximum légal (fiches F1669 et F2440 de service-public.gouv.fr, à revérifier chaque année). Tests : `tests/logic/v31.ts`.
- Objets de valeur : `valuables.ts` (prix et estimations à l'unité × `quantity`), comptés dans `wealth.ts` ; `shelves.ts` : `familyOf` = catégorie affichée (Pokémon, Montres, Or… ; tout produit de cartes va dans Pokémon sauf si le nom dit un autre jeu),
  `kindOf` = type dedans (Display, Coffret…), `guessShelf` = proposé d'après le nom, `Valuable.shelf` = choisi à la main ;
  `valuables/*` (`ValuablesHero`, `ValuableForm`, `Showcase`, `ObjectList`, `ObjectWindow`, `PriceRound` = prix à la chaîne, `Drawing` = dessins maison, aucune image). Vue gardée dans `noobtrack-objets-vue`.
  Import Excel `valuables/ImportValuables` + `import/xlsxRead.ts` (lecteur .xlsx maison) + `import/valuablesImport.ts`.
- Tests : `tests/logic/v38.ts`, `v39.ts`, `tests/e2e/{immo,valuables,credits}_ui.py`.
