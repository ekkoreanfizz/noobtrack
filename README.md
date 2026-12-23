# Noobitracker — suivi de patrimoine (version locale)

Toutes les données restent sur ton ordinateur, dans le stockage du navigateur.
Il n'y a plus de compte, de connexion ni de base Supabase.

## Sous Windows : Noobtrack.exe (rien à installer)

`npm run exe` fabrique `release/Noobtrack.exe` : un seul fichier qui contient l'appli,
le petit serveur des cours et Node.js. Double-clic, et Noobitracker s'ouvre dans sa propre
fenêtre (Edge, Chrome, Brave ou Vivaldi en mode appli). Les données sont aussi copiées à chaque
changement dans le dossier `donnees` à côté du `.exe`, et remises en place toutes seules
si le navigateur a été vidé.

## Sous Windows, avec Node.js installé

1. Installe [Node.js](https://nodejs.org) (version LTS), une seule fois.
2. Double-clique sur **`Noobtrack.bat`** : la première fois, il installe les composants
   (1 à 2 minutes), puis ouvre Noobitracker dans ton navigateur.
3. Dans Edge ou Chrome, clique sur l'icône **Installer l'appli** dans la barre d'adresse
   (ou menu ⋯ → Applications → Installer Noobitracker). Noobitracker a alors son icône dans le
   menu Démarrer et la barre des tâches, et s'ouvre dans sa propre fenêtre.

La fenêtre noire de `Noobtrack.bat` sert à aller chercher les cours, la recherche de
titres et le taux de la BCE : garde-la ouverte pendant que tu utilises l'appli
(tu peux la réduire). Sans elle, l'appli installée s'ouvre quand même avec toutes tes
données, mais sans mise à jour des cours.

## Lancer l'appli (développement)

Prérequis : [Node.js](https://nodejs.org) 20 ou plus récent.

```bash
npm install
npm run dev
```

Puis ouvre l'adresse affichée (par défaut http://localhost:5173).

Pour une version optimisée : `npm run build` puis `npm run preview`.

> Les cours et les indices de comparaison sont récupérés par un petit serveur
> local intégré à `npm run dev` / `npm run preview` (dossier `server/`).
> Ouvrir directement `dist/index.html` ne suffit pas : passe toujours par
> l'une de ces deux commandes.

## Où sont mes données ?

Dans le navigateur qui affiche l'appli, pour cette adresse précise
(`localhost:5173`). Conséquences :

- vider les données du navigateur efface tout ;
- un autre navigateur, un autre ordinateur ou un autre port (ex. `5174`) affiche une appli vide.

**Exporte régulièrement une sauvegarde** : Réglages → Sauvegarde →
*Sauvegarder maintenant*. Le fichier `.json` se restaure avec *Restaurer une sauvegarde*
(ou depuis l'écran d'accueil). L'appli te le rappelle (tous les 30 jours par défaut).

L'historique du portefeuille et du patrimoine net est enregistré
automatiquement, un point par jour, quand l'appli est ouverte
(il n'y a plus de tâche planifiée côté serveur).

## Récupérer les données de l'ancienne version en ligne

1. Ouvre l'ancienne appli (connecté), puis la console du navigateur (F12 → Console).
2. Colle :
   ```js
   copy(localStorage.getItem(Object.keys(localStorage).find((k) => k.startsWith('fin-tracker-v2'))))
   ```
3. Colle le contenu du presse-papiers dans un fichier texte nommé `ancienne-version.json`.
4. Dans la nouvelle appli : Réglages → *Restaurer une sauvegarde* → choisis ce fichier.

## Cours de bourse

Source : Yahoo Finance (API non officielle, sans garantie : elle peut changer ou
limiter les requêtes). Pour un code sans place de cotation, l'ordre essayé est
Paris (`.PA`), Amsterdam (`.AS`), Xetra (`.DE`), puis le code brut.
Pour forcer une place : `VIE.PA`, `EPA:VIE`, `BESI.AS`…

## Commandes utiles

| Commande | Rôle |
|---|---|
| `npm run dev` | appli + serveur local de cours |
| `npm run build` | compilation de production |
| `npm run preview` | sert la version compilée, avec le serveur de cours |
| `npm run typecheck` | vérification des types (appli + serveur) |
| `npm run lint` | vérification du code |
