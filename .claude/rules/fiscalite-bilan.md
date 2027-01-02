---
paths:
  - "src/components/{TaxSimulator,BilanPage,BilanInvest,Future,Projection,RatesPanel}.tsx"
  - "src/components/{tax,bilan,future}/**"
  - "src/components/settings/TaxParamsPanel.tsx"
  - "src/{tax,taxReturn,taxReview,placementTax,envelopeTax,household,rates,bilan,yearStory,retirement,estate}.ts"
  - "src/{useYearLines,usePrinting}.ts"
  - "src/data/**"
  - "server/rates.ts"
  - "tests/logic/v25.ts"
  - "tests/e2e/avenir_ui.py"
  - "src/perAdvice.ts"
  - "src/{workCosts,withheld}.ts"
---
# Fiscalité, Bilan, Avenir

## Fiscalité
- `tax.ts` : `Household` (seul/couple, parent isolé), `householdParts`, plafonnement du quotient familial (`qfCapped`, `bracketParts`), `computeDons` (au-delà du plafond à 75 % → 66 %) ; exemples de service-public.gouv.fr dans
  `tests/logic/v25.ts`. `household.ts` (`readHousehold`). `tax/Household`, `tax/Lever` (PER ; `Gifts` = les deux dons, un seul total), `tax/ReviewList` (`short` = texte dans un « ? »), bandeau `tax/TaxHero` : une seule barre (choix d'Aubin, 31/12/2026), les tranches du revenu, ou sans impôt le revenu à partir duquel il commence (`firstTaxedIncome`) ; `claimed` = sous 61 €, rien n'est réclamé (CGI, art. 1657, 1 bis). Sans impôt, `NothingToSave` remplace PER et dons et signale le LEP (`LEP_INCOME`, à relire chaque année).
- Prélèvement à la source (`withheld.ts`) : toujours sur l'année entière (taux ou montant du mois d'une fiche de paie ; le cumul `withheld`, saisi dans la déclaration, ne compte qu'en décembre ou pour une année passée). Taux juste = impôt avant dons ÷ net imposable.
- `paramsForIncomeOf` (`rates.ts`) : barème 2027 (`impotVote` de `taux.json`, loi n° 2026-1330 du 30 décembre 2026) tant que le barème de l'appli est celui d'avant ; sert aussi aux revenus 2027, dernier barème connu (à retirer quand `impot.year` passe à 2027).
- Crédits d'impôt (aide à domicile, garde hors domicile, syndicat) : `taxCredits.ts`, carte `tax/Credits`. Rendus même sans impôt (`back`), hors du taux juste ; 10 000 € au plus pour domicile + garde. Syndicat : pas avec les frais réels. À relire chaque année (F12, F8, F1).
- PER saisi par an ou par mois : `perPayment` = total de l'année, `perMonthly` = montant du mois (`perMonthly()` ne le rend que si 12 fois ce montant fait `perPayment`) ; le conseil dit alors à combien baisser ou monter, et ce qui dépasse le plafond.
- PER : `perAdvice.ts` (`tax/PerAdvice`) = montant conseillé par mois : tout ce qui est taxé à 30 % ou plus, dans la limite du plafond, réparti sur les mois restants ; à 11 %, aucun montant. Plafond (`perCapFor`, `tax/PerCap`) : 10 % du revenu de l'année d'avant (sinon de l'année), entre minimum et maximum légaux, plus `taxProfile.perUnused` (3 années d'avant) ; le chiffre de l'avis remplace tout. Plafond des indépendants pas calculé (dit à l'écran). Report des plafonds de 2026 : 3 ou 5 ans selon les pages officielles, à trancher avant 2030. Tests : `tests/logic/per_conseil.ts`.
- Frais réels (`workCosts.ts`, `tax/WorkCosts`) : barème kilométrique à relire chaque printemps, 40 km au plus, remboursements de l'employeur retirés avant de comparer aux 10 % ; comptés d'office seulement s'ils sont meilleurs (`withRealCosts`). Tests : `tests/logic/frais_reels.ts`.
- `placementTax.ts` + `tax/PlacementsCard` (impôt par compte si tout était retiré, ventes du CTO). `taxReview` : `yearEnd` = carte « Avant le 31 décembre » (pertes du CTO ; le PER n'y est pas, il est déjà dans sa carte). Plafond PER : revenu de l'an dernier sous le quart de celui de l'année = signalé (`doubtful`, souvent un seul mois saisi).
- « Préparer ma déclaration » (`tax/TaxReturnPage` + `tax/ReturnLines`, calcul `taxReturn.ts`) : cases à remplir / préremplies à vérifier / rien à déclarer. Coches `taxProfile.declared` (montant au moment de la coche : s'il change,
  la ligne est à refaire). Jusqu'à fin juin la page s'ouvre sur les revenus de l'année d'avant (`declaredYear`, écrits dans cette année-là par `setYear`).
- Changement d'année : `profileForNewYear` garde le foyer et le revenu, remet versements, dons et prélèvements à zéro. PERCO (ancien) jamais déductible, PER collectif oui. 3VG et 6NS ne sont pas préremplies.
- Numéros de cases = formulaire 2026 (`BOXES_CHECKED_FOR`) : à revérifier en avril 2027 (attention à 7UD, dédoublée en 7UQ en 2026 seulement à cause du plafond changé en cours d'année).

## Bilan
- Bilan en deux onglets, « Mois » et « Année » (choix d'Aubin, 30/12/2026 : pas de « Mon année » à part ; `readyMonth`), bandeau `bilan/BilanHero`. `bilan.ts` : écart poste par poste, `posts` (`bilan/PostsTable`), `savedFrom` (taux d'épargne sur les mois suivis), `statementMonths` (relevé ou budget prévu, mois par mois).
  Le Bilan déduit les remboursements des dépenses. « Mis de côté » = net de tous les comptes (de l'argent déplacé d'un compte à l'autre n'est pas de l'épargne) ; `savedSince` = seulement les mois suivis (« Même rythme »).
  `BilanPage` lit les jours de `settled().days`, comme l'accueil : les jours où les comptes ont été saisis ne sont pas une hausse, et c'est écrit sous le bandeau ; `all` ne sert qu'au patrimoine de fin d'un mois de saisie. Ventes, frais et « Mis de côté » comptent depuis le 1er du mois (ils sont datés).
  Performance = `investReturn` (`netWorthPeriod.ts`) : chaque jour sur l'argent placé ce jour-là, puis enchaîné, jamais « gagné ÷ valeur du premier jour ». « Saisies et corrections » (`typed`) ni vert ni rouge. Une ligne vendue s'arrête au prix de vente, avec sa date et son gain depuis l'achat. Tests : `tests/logic/v41.ts`, `tests/e2e/bilan_debut_ui.py`.
- « Télécharger en PDF » (demande d'Aubin, 02/01/2027 : un tableau de bord avec des camemberts, pas une impression de la page) : `bilan/BilanPaper` (`PaperRing`, `PaperCharts`), dessiné hors de la page seulement pendant l'impression (`usePrinting`), une feuille A4 pour un mois, deux pour une année, toujours en clair. Trop haut pour la feuille : `Sheet` réduit, ne coupe jamais. Mêmes calculs que l'écran (`useBilanInvest`, `yearRows`). Test `v4_bilan_ui.py`.
- Onglet « Année » : cartes « Ton épargne » et « Pour l'année suivante » (`bilan/YearCards`, calcul `yearStory.ts`). Part de `trackingStart` (jours de saisie écartés).
  « Même rythme » seulement à partir de 3 mois suivis. Jusqu'à fin mars l'onglet s'ouvre sur l'année passée (`storyYear`). Test `year_story_ui.py`.
- `yearLines` : performance de chaque ligne sur l'année (cours du 1er janvier, ou prix payé, ou cours du jour d'ajout si `initial`), achats et ventes compris, sans dividendes ; ligne écartée si le cours est à plus de 40 % du prix payé
  (division, autre devise). `useYearLines.ts` = même calcul par ligne dans les deux onglets.

## Avenir (`Future`)
- `retirement.ts`, `estate.ts` (barèmes de service-public.gouv.fr lus en décembre 2026, à revérifier chaque année).
- Retraite ne compte que les comptes cochés (`retirementAccounts`, `retirement.counts` ; au départ PER, PER collectif, PERCO) et le montant saisi (`retirement.monthly`), jamais l'épargne du Budget. Un livret coché garde son taux ; si seuls des livrets sont cochés, le montant du mois aussi (`onlyLivrets`).
- `future/SavingsCurve` : jusqu'au départ, intérêts et intérêts composés, mêmes chiffres que le bandeau. Mot affiché : « Inflation », avec une aide au survol (`help` des champs).
- Un seul taux à l'écran dans Retraite (`rate`), réglable dans le bandeau avec l'inflation : plus de prudent / moyen / favorable (demande d'Aubin, 02/01/2027). Le changer remet les deux autres à 2 points.
- Hypothèses communes à Retraite, à la carte Projection (Vue d'ensemble), aux dividendes et au remboursement anticipé : `assumptions` (4, 6 et 8 % au départ ; `rate` = moyen, `rateLow`/`rateHigh` = 2 points d'écart
  tant qu'ils ne sont pas saisis ; taux d'avant décembre 2026 ignorés sans `ratesV: 2`, écrire par `withRate`), `realRate` retire l'inflation.
  La carte Projection sépare les livrets (à leur taux, versements du budget compris quand ils visent un livret) du reste : `savingsSplit`, `projectSplit`. Un montant saisi à la main suit le taux des placements.
  Tests : `tests/logic/v31.ts`, `tests/e2e/avenir_ui.py`.
