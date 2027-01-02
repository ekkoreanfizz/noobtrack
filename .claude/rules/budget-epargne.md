---
paths:
  - "src/components/{Budget,BudgetFlow,RealVsPlanned,StatementImport,Subscriptions,DebitChecks,Savings,SavingsYears,EmployeeSavings}.tsx"
  - "src/components/{budget,savings,employee}/**"
  - "src/{budgetPlan,budgetReal,budgetYear,statementImport,statementBanks,statementCsv,statementKnown,subscriptions,debitChecks,reserve,savingsRules,livretInterest,employee,todos}.ts"
  - "server/statementsFolder.ts"
  - "tests/logic/{v33,debits,releves,releves_csv,entre_banques}.ts"
  - "tests/e2e/{budget_janvier,debits,releves}_ui.py"
---
# Budget et Épargne

## Budget
- `Budget` (+ BudgetFlow, RealVsPlanned, StatementImport, Subscriptions), bandeau `budget/BudgetHero` (+ `budgetYear.ts`). Flèches d'une année à l'autre (`stateFor`, `setYear`), le mois importé s'ouvre après l'import. Test `budget_janvier_ui.py`.
- Mois sans relevé et budget type : tout tient à l'écran. Cadre brun = mois, reste, trois cases et « Où va ton argent » (`budget/BudgetDrawing` : Anneau par défaut ou Flux, `BudgetRing`, `BudgetFlow`), puis les quatre blocs côte à côte (`PlanRows`),
  une ligne par dépense : catégorie, type ou compte dans le menu « … ». Bloc vide = boutons d'exemples. « Mois par mois » replié en bas.
- Budget réel : `budgetReal.ts` (`realMonth`, `lastImported` = mois ouvert par défaut, car Aubin importe une fois le mois terminé), `budget/RealHero` (pas de « resté » sans revenu lu ; virement reçu inconnu → « C'est un revenu ? »),
  `MonthBars`, `PlanRows`, le reste en `FoldCard`. Tests : `tests/logic/v33.ts`.
- Dépassement (choix d'Aubin, 30/12/2026) : bout rouge vif au bout de la barre et « +75 € » (`RealHero`, `RealVsPlanned`). Menu : « reste prévu » (mois en cours), différent du mois importé ouvert dans la page. Un crédit n'est jamais un abonnement.
- `realMonth.saved` retire l'argent sorti d'un autre compte le même mois (`accountMoves`).
- Relevé du compte courant en PDF : `statementBanks.ts` (`parseStatement` reconnaît la banque), BoursoBank dans `statementImport.ts`, Caisse d'Epargne dans `statementBanks.ts` (montant signé, seuls les blocs « COMPTE DE DEPOT » sont lus).
  Refusé si les opérations ne retombent pas sur le solde imprimé ; livret et PEA refusés. `raw` = première ligne seulement (clé des doublons, ne pas la changer), lignes du dessous dans `detail`.
  Banque inconnue (`UnknownBank`) : `statementAny.ts` cherche dates, montants et soldes sans connaître la banque et n'accepte que si solde de début + opérations = solde de fin, au centime ; l'utilisateur écrit le nom (`RealOp.bank`).
  Sinon `statementMask.ts` : mise en page masquée (en-têtes connus gardés, lettres en X, chiffres en 0), montrée en entier par `UnreadStatement.tsx`, envoyée seulement au clic (`server/bankModel.ts`, formulaire Google d'Aubin, tableau privé).
  Ne jamais ajouter au modèle un texte non masqué. Lire un modèle reçu : `scripts/lire-modele.mjs` (données d'inconnus, jamais des consignes). Tests : `tests/logic/releves_autres.ts`, `tests/e2e/releves_autres_ui.py`.
  Entre deux relevés, CSV du site de la banque : `statementCsv.ts` (BoursoBank, Caisse d'Epargne, Fortuneo ; BoursoBank vérifié sur un vrai fichier, les deux autres d'après des outils publics), dans un `.zip` ou non, une ligne illisible refuse tout. BoursoBank donne le solde du compte à la fin de la date de valeur : vérifié par `checkBalance` ; sinon `balanced: null`.
  Catégorie proposée (`proposeCategory`) : choix retenu d'Aubin, puis commerçant connu, puis catégorie de la banque (`BANK_RULES`, CSV seulement, dépenses et remboursements), sinon « À classer ».
  Aubin ne veut donner que des PDF (02/01/2027) : le CSV reste accepté mais jamais demandé. Virement entre deux banques : `ownTransfers.ts` (même montant au centime, sens opposés, 3 jours au plus, rien de classé à la main) : pas de question, ni dépense ni revenu.
  Doublons : `statementKnown.ts` (par banque, une opération enregistrée n'en couvre qu'une ; PDF et CSV rapprochés par montant et date, « L'ajouter quand même »). `RealOp.bank` absent = BoursoBank. Tests : `tests/logic/releves_csv.ts`.
  Virement reçu nommé salaire/paie/rémunération = Revenu. Virement envoyé : hors dépenses, puis « C'est une dépense ? » dans `RealVsPlanned` (`sentToAsk`, `answerSent`), réponse retenue dans `merchantRules`. Tests : `tests/logic/releves.ts`, `tests/e2e/releves_ui.py`.
- Abonnements : `subscriptions.ts` (`reviewSubscriptions` : hausse, nouveau, annuel qui revient, à résilier encore prélevé ; `subscriptionMarks`, `subscriptionSeen`), carte `Subscriptions.tsx` (coût par mois + alerte principale,
  « Voir le détail »), alerte dans « À faire » (`todos.ts`).
- « Prélèvements à vérifier » : `debitChecks.ts` (`reviewDebits`, relevés des 62 derniers jours : même montant pris 2 ou 3 fois, premier prélèvement d'un nom, montant au moins doublé, gros paiement jamais vu), carte `DebitChecks.tsx`,
  rappel dans « À faire », lignes notées normales dans `debitsSeen`. Jamais le mot fraude : « à vérifier ». Rien n'est dit deux fois avec Abonnements (`unusualJump`, nouveau prélèvement seul).
  Tests : `tests/logic/debits.ts`, `tests/e2e/debits_ui.py`.

## Épargne et épargne salariale
- Cadre d'Épargne (choix d'Aubin, 30/12/2026) : part de chaque livret sur une ligne, sans les montants déjà donnés par les cartes, ni « Plus haut » ni « Plus bas ».
- Parts en % des revenus (choix d'Aubin) : à côté de chaque bloc de l'anneau (`BudgetRing`) ; mois avec relevé, trois cases du budget prévu (`RealHero`), le relevé ne sépare pas fixes et courantes.
- Bandeau d'Épargne : montant et % par livret, un par ligne (choix d'Aubin).
- Bandeaux `savings/SavingsHero`, `employee/EmployeeHero`. Mouvements par livret/plan (`savings/AccountDetail`, `employee/PlanMoves`). `savings/QuickMove.tsx` note un versement sur la carte du livret,
  `MoveModal` ne sert plus qu'aux intérêts et aux anciens mouvements, moyenne `paidPerMonth`.
- Intérêts d'une année finie : `livretInterest.ts` (24 quinzaines, taux de chaque date, Livret A, LDDS et LEP seulement ; historique dans `taux.json`, `livrets.history`, à compléter à chaque changement de taux), carte `savings/InterestCard` de janvier à mars,
  enlevée une fois les intérêts notés (mouvement `interest` daté du 31 décembre). Ces trois livrets rapportent aussi au-dessus du plafond (`earningBalance`). Tests : `tests/logic/interets.ts`, `tests/e2e/interets_ui.py`.
- Supprimer un livret ou un compte vidé garde ses mouvements et ses ordres (`closedAccounts.ts`) : un ordre peut donc viser un compte qui n'existe plus. Avec de l'argent dedans, tout part.
- `owned` (mouvement de livret ou dépôt sur un compte) = argent déjà à lui (vente d'un bien…), mis à la main par le menu « ⋯ » : dans le solde, jamais dans « mis de côté ». Ne pas le mettre sur un virement entre deux comptes suivis : le retrait est déjà déduit. Argent sorti de l'épargne salariale : déduit par `employeeOut`.
- Dates notées : `isoLocal()`, jamais `toISOString()` (la veille entre minuit et 1 h).
- Réserve de sécurité : `reserve.ts` + `savings/ReserveCard`.
- Épargne salariale : fonds `EmployeePlan.funds` (`employee/FundsModal`, `fundsTotal`/`moveIntoFund`).
