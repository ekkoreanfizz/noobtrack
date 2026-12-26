---
paths:
  - "src/components/{Budget,BudgetFlow,RealVsPlanned,StatementImport,Subscriptions,DebitChecks,Savings,SavingsYears,EmployeeSavings}.tsx"
  - "src/components/{budget,savings,employee}/**"
  - "src/{budgetPlan,budgetReal,budgetYear,statementImport,subscriptions,debitChecks,reserve,savingsRules,employee,todos}.ts"
  - "server/statementsFolder.ts"
  - "tests/logic/{v33,debits}.ts"
  - "tests/e2e/{budget_janvier,debits}_ui.py"
---
# Budget et Épargne

## Budget
- `Budget` (+ BudgetFlow, RealVsPlanned, StatementImport, Subscriptions), bandeau `budget/BudgetHero` (+ `budgetYear.ts`). Flèches d'une année à l'autre (`stateFor`, `setYear`), le mois importé s'ouvre après l'import. Test `budget_janvier_ui.py`.
- Mois sans relevé et budget type : tout tient à l'écran. Cadre brun = mois, reste, trois cases et « Où va ton argent » (`budget/BudgetDrawing` : Anneau par défaut ou Flux, `BudgetRing`, `BudgetFlow`), puis les quatre blocs côte à côte (`PlanRows`),
  une ligne par dépense : catégorie, type ou compte dans le menu « … ». Bloc vide = boutons d'exemples. « Mois par mois » replié en bas.
- Budget réel : `budgetReal.ts` (`realMonth`, `lastImported` = mois ouvert par défaut, car Aubin importe une fois le mois terminé), `budget/RealHero` (pas de « resté » sans revenu lu ; virement reçu inconnu → « C'est un revenu ? »),
  `MonthBars`, `PlanRows`, le reste en `FoldCard`. Tests : `tests/logic/v33.ts`.
- `realMonth.saved` retire l'argent sorti d'un autre compte le même mois (`accountMoves`).
- Relevé du compte courant Bourso : PDF texte, `statementImport.ts`. Virement reçu nommé salaire/paie/rémunération = Revenu.
- Abonnements : `subscriptions.ts` (`reviewSubscriptions` : hausse, nouveau, annuel qui revient, à résilier encore prélevé ; `subscriptionMarks`, `subscriptionSeen`), carte `Subscriptions.tsx` (coût par mois + alerte principale,
  « Voir le détail »), alerte dans « À faire » (`todos.ts`).
- « Prélèvements à vérifier » : `debitChecks.ts` (`reviewDebits`, relevés des 62 derniers jours : même montant pris 2 ou 3 fois, premier prélèvement d'un nom, montant au moins doublé, gros paiement jamais vu), carte `DebitChecks.tsx`,
  rappel dans « À faire », lignes notées normales dans `debitsSeen`. Jamais le mot fraude : « à vérifier ». Rien n'est dit deux fois avec Abonnements (`unusualJump`, nouveau prélèvement seul).
  Tests : `tests/logic/debits.ts`, `tests/e2e/debits_ui.py`.

## Épargne et épargne salariale
- Bandeaux `savings/SavingsHero`, `employee/EmployeeHero`. Mouvements par livret/plan (`savings/AccountDetail`, `employee/PlanMoves`). `savings/QuickMove.tsx` note un versement sur la carte du livret,
  `MoveModal` ne sert plus qu'aux intérêts et aux anciens mouvements, moyenne `paidPerMonth`.
- Supprimer un livret ou un compte vidé garde ses mouvements et ses ordres (`closedAccounts.ts`) : un ordre peut donc viser un compte qui n'existe plus. Avec de l'argent dedans, tout part.
- `owned` (mouvement de livret ou dépôt sur un compte) = argent déjà à lui (vente d'un bien…), mis à la main par le menu « ⋯ » : dans le solde, jamais dans « mis de côté ». Ne pas le mettre sur un virement entre deux comptes suivis : le retrait est déjà déduit. Argent sorti de l'épargne salariale : déduit par `employeeOut`.
- Dates notées : `isoLocal()`, jamais `toISOString()` (la veille entre minuit et 1 h).
- Réserve de sécurité : `reserve.ts` + `savings/ReserveCard`.
- Épargne salariale : fonds `EmployeePlan.funds` (`employee/FundsModal`, `fundsTotal`/`moveIntoFund`).
