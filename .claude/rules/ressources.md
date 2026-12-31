---
paths:
  - "src/components/Resources.tsx"
  - "src/components/resources/**"
  - "src/components/market/Video*.tsx"
  - "src/{feeds,follows,videoTitles,textTitles,titleNames}.ts"
  - "src/{useVideoTitles,useLastVideo,useReleases,useVideo,useArticles,useSummaries,useMine}.ts"
  - "server/{feeds,channels,summaries}.ts"
  - "resumes.json"
  - "tests/e2e/ressources_ui.py"
---
# Ressources : vidéos et lectures

- Page `resources`, `components/Resources.tsx` : un hub (`resources/Hub`, dernières vidéos et articles de ceux que l'on suit, 3 par personne au plus dans « Tous », un rond = une personne) ; un clic ouvre la vidéo
  (`VideoPage` : `PlayerView`, lecteur officiel youtube-nocookie + une colonne à côté, `SummaryList` d'abord, puis les titres ou les parties, graphique dessous) ou l'article (`ArticlePage`).
- « Ses dernières analyses » (`resources/Analyses`, `MiniChart`) : sous une rangée de vidéos quand on choisit Le Podcast de la Bourse. Une carte par titre de ses vidéos de moins de 2 mois (titres et minutes lus tout seuls dans les sommaires), ceux de l'utilisateur d'abord, 9 puis « Voir les … titres » ;
  zones de `videoZones.ts` (date écrite si elles viennent d'une vidéo plus ancienne, « Pas de zone relevée » sinon), phrase de `resumes.json`. Un clic ouvre la vidéo sur ce titre (`first`).
- Qui on suit : `src/follows.ts` (chaînes `noobtrack-chaines`, auteurs Substack `noobtrack-lectures`). Listes vides au départ, avec des idées (`IDEAS`, identifiants vérifiés sur YouTube) ; `startFollows` garde l'ancienne liste de ceux qui se servaient déjà de la page.
  Ajout par adresse : `/api/chaine` (`server/channels.ts`, lit la page de la chaîne, cookies facultatifs refusés). Images des vidéos : `/api/vignette` (la page ne contacte pas YouTube pour cela), sinon la couleur de la personne.
- `useReleases.ts` : vidéos longues et directs de chaque chaîne, gardés dans `noobtrack-sorties` pour les pannes (une chaîne sans direct répond 404 : normal). Le Podcast de la Bourse : seulement ses vidéos de bourse (`wanted`).
- Résumé écrit et titres : seulement Le Podcast de la Bourse et le « Point de marché » de Nicolas Chéron ; les autres chaînes montrent leurs parties.
- Titres de l'utilisateur en premier, étiquettes `resources/Tie`, `useMine`. `VideoTitleModal` (vidéos à la minute `?start=`, phrases `Quotes`, graphique). Collage en un clic `PasteButton` (presse-papiers, sinon zone de texte).
- Titres lus dans les chapitres : `videoTitles.ts` (`titlesOf` : table de noms → symbole vérifiée sur Yahoo, sinon `searchTitles` = nom exact seulement, clé `noobtrack-titres-video`), `useVideoTitles.ts` (`seenKey` : titres vus).
  Noms en plus : `titleNames.ts` (symboles vérifiés sur Yahoo).
- Lecture de textes sans IA `textTitles.ts` : `readArticle` (parties par titre, thèmes par mots-clés, phrases à la première personne citées telles quelles ; une phrase sur un autre nom n'est pas attribuée) et
  `readTranscript` (minute de chaque titre).
- Nicolas Chéron (`CHERON`, `isMarketPoint`) : ses sommaires ne nomment aucun titre → transcription collée par l'utilisateur (`useVideo`, clé `noobtrack-transcriptions`).
- Lectures : `ArticleView`, via `src/feeds.ts` et `server/feeds.ts` (`/api/flux`, seulement `*.substack.com/feed` et les flux de chaîne YouTube). Articles de Marc Bond payants depuis mi-novembre 2026
  (flux coupé, « Read more ») → article collé (`useArticles`, clé `noobtrack-articles-lus`) ; seul le résultat est gardé, jamais le texte.
- Flux : listes automatiques de YouTube `playlist_id=UULF…` (vidéos longues) et `UULV…` (directs), car le flux d'une chaîne n'a que 15 vidéos, courtes comprises. Aucune image de la vidéo dans le dépôt (public).
- Flux YouTube en panne (503), carte de « Marché de la semaine » → `useLastVideo.ts` : dernière vidéo lue (`noobtrack-derniere-video`) ou celle du dernier résumé si elle est plus récente (`lastKnown`), un message, nouvel essai toutes les 5 min.
  Pour écrire un résumé quand le flux est en panne : lire la page de la chaîne dans le navigateur de l'appli Claude.

## Résumés des vidéos : `resumes.json` (racine)
- Écrits par Claude à partir de la vraie transcription (bouton « Afficher la transcription » de YouTube, dans le navigateur de l'appli Claude sur le PC d'Aubin), avec nos mots, la minute de chaque point, `symbol` = graphique,
  `titles` = ce qu'il dit de chaque titre (`text`, relié par la minute), et la liste elle-même si le sommaire n'en nomme pas (symboles vérifiés sur Yahoo).
- Lus sur GitHub `main` par `/api/resumes` (`server/summaries.ts`) : pousser ce seul fichier sur `main` met l'appli à jour sans nouvelle version. Ne jamais y mettre la transcription elle-même.
- Vidéo hebdomadaire « ETFs » de Tradosaure (`channel` « Tradosaure ») : son sommaire ne nomme aucun ETF. Relire le nom de chaque ETF à l'écran (barre du haut du graphique), la transcription ne suffit pas (« produits de base » = consommation de base) ; `index` = l'indice suivi, en toutes lettres.
