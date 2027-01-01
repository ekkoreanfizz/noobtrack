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

## Publier une version
1. Monter `version` dans `package.json` et écrire les nouveautés dans `NOUVEAUTES.md` (affichées dans l'appli).
2. Commit + `git -c push.negotiate=true push origin HEAD:main`.
3. GitHub Actions (`.github/workflows/release.yml`) fabrique l'exe et crée la release `vX.Y.Z` avec le SHA-256
   dans les notes (~2 min 30). Le dépôt `ekkoreanfizz/noobtrack` est public : rien de personnel dedans.
   Pousser un tag ou créer une release depuis la session est bloqué : passer par ce workflow.
4. `node scripts/code-version.mjs X.Y.Z` : lire la liste des commits depuis la version d'avant. Tous connus et voulus → donner à Aubin, dans son projet, le code affiché (l'appli le demande pour installer).
   Un commit inconnu → ne pas donner le code, le prévenir. Ne jamais écrire ce code sur GitHub ni dans `NOUVEAUTES.md`.
- L'appli (`server/update.ts`) vérifie la release et le code, télécharge, contrôle le SHA-256, renomme l'exe en
  `Noobtrack-ancien.exe`, met le nouveau, relance avec `spawn(exe, [process.argv[1], '--apres-maj'])`
  (avec pkg, l'entrée de l'appli doit être le 1er argument, sinon l'exe démarre en Node nu).
- Fin de message de commit : les lignes données par la session (`Co-Authored-By`, `Claude-Session`).

## Où sont les consignes détaillées
Rangées par sujet dans `.claude/rules/`. Claude Code les charge tout seul quand un fichier du sujet est lu ou modifié. **Avant de travailler sur un sujet, vérifier que sa fiche est
chargée ; sinon la lire** (une recherche `grep` ou une modification par `sed` ne la charge pas).

| Fiche | Sujet |
|---|---|
| `marche.md` | Marché (jour, semaine), Secteurs, Agenda, actualité du soir, « Ta journée » |
| `titres.md` | Mes titres, fiche d'un titre, Entreprise, Prix, notes des entreprises, watchlist |
| `graphique.md` | graphique des titres, figures, supports, zones des vidéos |
| `investissements.md` | comptes, positions, cours, performance, dividendes, pays et secteurs des fonds, contrats PER/AV |
| `ressources.md` | vidéos, lectures, résumés |
| `fiscalite-bilan.md` | Fiscalité, déclaration, Bilan, Avenir (retraite, succession) |
| `budget-epargne.md` | Budget, relevés, abonnements, prélèvements, Épargne, épargne salariale |
| `immo-objets.md` | Immobilier, prêts, Crédits, Objets de valeur |
| `coffre-serveur.md` | mot de passe, données et copies, exe, mise à jour, automatismes, Réglages |
| `affichage.md` | mise en page, « Personnaliser », bandeaux, zoom, animations |

## Organisation du code (`src/`)
- `types.ts` (AppState, multi-années), `defaults.ts`, `format.ts` (eur, fr, uid…), `fx.ts` (dollars), `theme.tsx`. Calculs dans `src/*.ts`, écrans dans `src/components/`,
  APIs dans `server/*.ts` (Vite : `server/localApi.ts` ; exe : `server/standalone.ts`), tests logiques `tests/logic/`, tests d'écran `tests/e2e/`.
- Données : `store` (`src/store.ts`, jamais `localStorage` directement), clé `fin-tracker-v2`, + copie dans `donnees/noobtrack.json` via `/api/donnees` (`fileStore.ts`).
- Menu en 3 parties (`Sidebar.tsx` LINKS : Patrimoine / Investir / Suivi). Pages chargées à la demande (`App.tsx`, LOADERS).
- Patrimoine : `wealth.ts`, `netWorthPeriod.ts` (consignes dans `investissements.md`). Divers : `allocation.ts` (répartition cible), `todos.ts` (« À faire »), `undo.ts`.

## Règles valables partout
- La page ne contacte que l'appli et le lecteur YouTube (`PROTECT` dans `server/standalone.ts`) : tout nouveau site passe par une API de `server/`.
- `server/*` : le Node de l'exe ne connaît que l'anglais → jamais `en-CA`, `sv-SE` ou `fr-FR` (dates `MM/JJ/AAAA`), passer par `server/zoneDay.ts`.
- Écrans : hauteurs en vh → `calc(Nvh/var(--ui-zoom,1))` ; positions écran (`getBoundingClientRect`, `clientX`) → diviser par `currentUiZoom()` ; rangée de cases avec des montants → classe `.amount-boxes` ;
  grand cadre de haut de page → `page-band`. PC seulement, pas de version téléphone.
- Un dividende est noté dans la devise de son compte : toujours passer par `dividendEur` (`returnRate.ts`) pour l'additionner.
- Dépôt public : jamais les chiffres de Yahoo, ssga.com ou CompaniesMarketCap, ni transcription, ni image de vidéo, ni zones des vidéos réservées aux abonnés.
- Zone Bourse : leurs CGU interdisent toute reprise, même un lien sans autorisation → ne pas l'utiliser.
- `scores.json` (environ 150 000 tokens sur une ligne) et `package-lock.json` : ne jamais les lire en entier, extraire seulement ce qu'il faut (`node -e`, `jq`).
- À refaire chaque année : barèmes et frais (service-public.gouv.fr), numéros de cases en avril 2027, `marketDays.ts` et `agenda.json` 2028 fin 2027.

## À savoir
- Nom affiché : « Noobitracker » (choix d'Aubin, 23 déc. 2026). Gardent l'ancien nom, sinon mise à jour ou données perdues : le dépôt, `Noobtrack.exe`
  (`ASSET` dans `server/update.ts`, qui ne suit pas la redirection d'un dépôt renommé), `donnees/noobtrack*.json`, les clés `noobtrack-…`.
- Icône : dessin `public/icons/noobtrack.svg`, logo du menu `components/LogoMark.tsx`, icône de l'exe `scripts/noobtrack.ico` posée par `scripts/exe-icon.mjs`
  (à la place de celle de Node.js, mêmes octets). Fichiers gardés 1 an en cache : si l'icône change, monter `?v=` dans `index.html` et le manifeste.
- Yahoo refuse un User-Agent de navigateur complet : garder l'UA court des fichiers `server/*`.
- Les fichiers de plus de ~300 lignes ont été découpés : garder des fichiers courts.
- Ne jamais committer de données personnelles (relevés, montants réels d'Aubin) : le dépôt est public.
- Tenir ces fiches à jour : écrire ce qui est vrai maintenant dans la fiche du sujet, à la place de l'ancienne ligne (pas d'historique par version : git le garde). Dans `CLAUDE.md`, seulement ce qui sert partout ;
  le garder sous 100 lignes.
