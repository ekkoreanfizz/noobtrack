---
paths:
  - "src/components/{Resources,Readings}.tsx"
  - "src/components/resources/**"
  - "src/components/market/Video*.tsx"
  - "src/{feeds,videoTitles,textTitles,titleNames}.ts"
  - "src/{useVideoTitles,useLastVideo,useMarketPoint,useArticles,useSummaries,useMine}.ts"
  - "server/{feeds,summaries}.ts"
  - "resumes.json"
  - "tests/e2e/ressources_ui.py"
---
# Ressources : vidéos et lectures

- Page `resources`, `components/Resources.tsx`, en onglets (vendredi / mardi / lectures), tout dans la page : `resources/PlayerView` (lecteur officiel youtube-nocookie + une colonne à côté : `SummaryList` d'abord, puis les titres),
  `TitleChart`, `PasteSteps`. Titres de l'utilisateur en premier, étiquettes `resources/Tie`, `useMine`. `VideoTitleModal` (vidéos à la minute `?start=`, phrases `Quotes`, graphique). Collage en un clic `PasteButton` (presse-papiers, sinon zone de texte).
- Titres lus dans les chapitres : `videoTitles.ts` (`titlesOf` : table de noms → symbole vérifiée sur Yahoo, sinon `searchTitles` = nom exact seulement, clé `noobtrack-titres-video`), `useVideoTitles.ts` (`seenKey` : titres vus).
  Noms en plus : `titleNames.ts` (symboles vérifiés sur Yahoo).
- Lecture de textes sans IA `textTitles.ts` : `readArticle` (parties par titre, thèmes par mots-clés, phrases à la première personne citées telles quelles ; une phrase sur un autre nom n'est pas attribuée) et
  `readTranscript` (minute de chaque titre).
- Nicolas Chéron (`CHERON_CHANNEL`, `marketPointVideo`) : ses sommaires ne nomment aucun titre → transcription collée par l'utilisateur (`useMarketPoint`, clé `noobtrack-transcriptions`).
- Lectures : `Readings.tsx` + `ArticleView`, via `src/feeds.ts` et `server/feeds.ts` (`/api/flux`, seulement `*.substack.com/feed` et les flux de chaîne YouTube). Articles de Marc Bond payants depuis mi-novembre 2026
  (flux coupé, « Read more ») → article collé (`useArticles`, clé `noobtrack-articles-lus`) ; seul le résultat est gardé, jamais le texte.
- Flux : listes automatiques de YouTube `playlist_id=UULF…` (vidéos longues) et `UULV…` (directs), car le flux d'une chaîne n'a que 15 vidéos, courtes comprises. Aucune image de la vidéo dans le dépôt (public).
- Flux YouTube en panne (503) → `useLastVideo.ts` : dernière vidéo lue (`noobtrack-derniere-video`) ou celle du dernier résumé si elle est plus récente (`lastKnown`), un message, nouvel essai toutes les 5 min.
  Pour écrire un résumé quand le flux est en panne : lire la page de la chaîne dans le navigateur de l'appli Claude.

## Résumés des vidéos : `resumes.json` (racine)
- Écrits par Claude à partir de la vraie transcription (bouton « Afficher la transcription » de YouTube, dans le navigateur de l'appli Claude sur le PC d'Aubin), avec nos mots, la minute de chaque point, `symbol` = graphique,
  `titles` = ce qu'il dit de chaque titre (`text`, relié par la minute), et la liste elle-même si le sommaire n'en nomme pas (symboles vérifiés sur Yahoo).
- Lus sur GitHub `main` par `/api/resumes` (`server/summaries.ts`) : pousser ce seul fichier sur `main` met l'appli à jour sans nouvelle version. Ne jamais y mettre la transcription elle-même.
