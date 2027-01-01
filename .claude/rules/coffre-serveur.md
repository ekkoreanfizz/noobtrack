---
paths:
  - "src/vault/**"
  - "src/components/vault/**"
  - "src/components/settings/{SecurityPanel,AutomationsPanel}.tsx"
  - "src/components/{Settings,SettingsCards,StorageAlert,DataChoice,UpdateCard,UpdateBanner}.tsx"
  - "src/{store,fileStore,backup,update,automations,said,localSnapshots,useLocalStorage}.ts"
  - "server/{standalone,localApi,update,evening,statementsFolder,zoneDay}.ts"
  - "server/windows/**"
  - "{server/banks,src/bankLink}.ts"
  - "src/components/settings/BankLinks.tsx"
  - "scripts/*.mjs"
  - "tests/logic/coffre.ts"
  - "tests/e2e/{coffre,automatismes,maj,banques}_ui.py"
---
# Coffre, données, exe, mise à jour, automatismes

## Mot de passe et chiffrement
- Mot de passe obligatoire avec Noobtrack.exe (pas en dev, où il n'y a pas de dossier `donnees`). `src/store.ts` remplace `localStorage` partout (règle eslint) : une fois l'appli ouverte, les valeurs vivent en mémoire et sont écrites
  chiffrées (`noobitracker-coffre` dans le navigateur, même format dans `donnees/noobtrack.json`, les copies et les sauvegardes). Seuls le thème et le zoom restent lisibles.
- `src/vault/` : `crypto.ts` (AES-256-GCM, clé de données emballée par mot de passe PBKDF2 600 000, clé de secours, Windows Hello « prf »), `session.ts` (ouverture, verrou, choix des données), `window.ts` (une fenêtre à la fois),
  `idle.ts`, `copies.ts` (chiffre les anciennes copies via `/api/copies`), `ways.ts`, `remember.ts` (propose au navigateur d'enregistrer le mot de passe). Écrans `components/vault/*`, ouverts par `Gate` avant que `App` soit chargée.
  `LockScreen` : Windows Hello activé → son bouton seul, le champ du mot de passe n'existe dans la page qu'après « Utiliser le mot de passe » (sinon Chrome ouvre son cadre dès l'ouverture) ; sans lui, le champ directement.
- Perdre mot de passe ET clé de secours = données perdues. Test : `tests/e2e/coffre_ui.py` (son propre serveur), logique `tests/logic/coffre.ts`.

## Fichier de données
- Une copie par jour (7 jours) dans `donnees/copies`. Fichier illisible : `GET /api/donnees` répond `probleme: 'abime' | 'bloque'`, `prepare()` donne `damaged` / `blocked`, `vault/DamagedScreen.tsx` propose les copies lisibles
  (`goodCopies`, `takeBack`). Le fichier abîmé part dans `copies/*.abime` et n'écrase jamais une bonne copie ; écriture vidée sur le disque avant d'être renommée (`writeWhole`).
- Trois échecs d'enregistrement de suite : `fileMirror.failing`, bandeau `StorageAlert`. `backup.ts` : une sauvegarde complète enlève les clés qu'elle n'a pas. `said.ts` : erreurs de réseau en français.

## Serveur et mise à jour
- `server/standalone.ts` : port 5173, s'arrête 3 min après la fermeture de la fenêtre. Règle de sécurité `PROTECT` : la page ne contacte que l'appli et le lecteur YouTube → tout nouveau site passe par une API de `server/`.
- `server/update.ts` : `download` abandonne si la connexion coupe ou se tait 30 s, bouton « Réessayer ». Pas de signature de mise à jour : sa clé serait dans le même compte GitHub, donc sans effet si le compte est volé.
  Déroulé de la mise à jour : voir « Publier une version » dans `CLAUDE.md`.
- Avancée (choix d'Aubin : une ligne et une barre, pas d'étapes, pas de page) : `GET /api/update/avancee` (octets écrits, lus par la page toutes les 0,4 s), `useUpdateStage` partagé entre `UpdateBanner` et `UpdateCard`, dessin `UpdateProgress`.
  Pourcentage pour le téléchargement seulement, puis « Installation… », « Redémarrage… ». Test de bout en bout avec un faux GitHub : `tests/e2e/maj_ui.py`, à passer à chaque changement de `server/update.ts`.
- Le Node de l'exe ne connaît que l'anglais : jamais `en-CA`, `sv-SE` ou `fr-FR` dans `server/*` (dates `MM/JJ/AAAA`), passer par `server/zoneDay.ts`.

## Automatismes et Réglages
- `automations.ts`, `settings/AutomationsPanel` ; tâche Windows à 18 h 30 → `Noobtrack.exe --veille` (`server/evening.ts`, `server/windows/powershell.ts`) qui lit `donnees/veille.json` (en clair : noms de titres et alertes,
  jamais de montants) ; dossier `releves` (`server/statementsFolder.ts`) ; rythme de lecture des cours (`every`, 30 min de base, choix d'Aubin ; 0 : à l'ouverture seulement), suivi par `useAutoQuotes`, `DailyRecap` et `useDayMoves`. Test : `tests/e2e/automatismes_ui.py`.
- `Réglages` en quatre onglets, Général, Données et sécurité, Apparence, Taux et frais (choix d'Aubin, 31/12/2026 ; plus de « Taille du texte », le zoom du menu suffit) (`PageTabs`, `components/settings/*`, `SecurityPanel`, UpdateCard). `appearance.menuAmounts` = montants du menu (allumé par défaut ; éteint, ils disparaissent). Choix d'Aubin : ni œil dans le menu, ni flou.

## Lire tes banques automatiquement
- Option éteinte au départ (Réglages › Général, `settings/BankLinks.tsx`), demandée par Aubin : un interrupteur, une recherche de banque, « Couper l'accès ». Jamais essayée sur une vraie banque (01/01/2027).
- Passe par Enable Banking (docs : enablebanking.com/docs/api/reference), avec l'application gratuite de l'utilisateur, limitée aux comptes qu'il y a reliés. `bankLink.ts` garde la clé `.pem` dans le coffre (`noobtrack-banques`),
  signe un laissez-passer de 10 minutes dans la page ; `server/banks.ts` (`/api/banques`) ne reçoit que lui, ne garde rien et ne connaît que six appels, aucun paiement. Ne jamais envoyer la clé au serveur, ni lire depuis la tâche du soir.
- Retour de la banque : https obligatoire, donc `https://localhost/noobtrack`, que rien n'écoute ; l'utilisateur colle l'adresse (`codeIn` vérifie `state`).
- Lecture à l'ouverture puis toutes les 6 h au plus (souvent 4 lectures par jour permises), compte courant seul, opérations passées en compte seulement, une ligne illisible refuse tout. Doublons : `seen` (déjà lues, même effacées du Budget), puis `findKnown`.
- « beta » chez Enable Banking = liaison récente et peu utilisée, pas instable (leur aide). Tests : `tests/logic/banques.ts`, `tests/e2e/banques_ui.py` (faux service dans le serveur).
