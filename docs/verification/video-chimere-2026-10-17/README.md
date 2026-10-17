# Chimère sauvegardée et vidéo WebM — 17 octobre 2026

## Implémenté

- **Chimère dans la composition.** `SceneObject.graftedTo` est un champ optionnel : `{ host, seat: [x, y, z, lacet] }`. Il n'est accepté que sur une lettre ou une goutte, greffée sur une mascotte de la scène, avec une place à moins de 30 cm du centre. Les anciennes compositions se chargent sans changement.
  - **Commande `syncGrafts`** (positions et greffes, libellé « Devenir une chimère »). Elle est envoyée à la validation d'un geste, à la sortie d'Incarner, et seule dans sa propre transaction quand la simulation crée ou défait une greffe hors geste (« Devenir une chimère » ou « Arracher une partie »).
  - **Moteur hybride.** `load` pose les greffes du document. `applyDocument` les réconcilie quand le document les change. `restore(checkpoint, doc)` les réaligne sur le document restauré : un instantané pris juste après une greffe spontanée reste annulable. `World.setGrafts` éloigne de 8 mm une partie libérée et impose un délai de 2 s, pour qu'elle ne se regreffe pas aussitôt.
  - **Contrôleur.** Supprimer, avaler ou remplacer l'hôte libère ses parties ; une copie d'une partie est une lettre libre. La relecture valide les identifiants de `syncGrafts`.
- **Vidéo WebM.** `src/services/video.ts` filme le canevas : `captureStream(30)` et `MediaRecorder`, en VP9, sinon VP8, WebM ou MP4, à 6 Mbit/s et au plus 15 s. **Export → Vidéo → Filmer la scène** ferme les réglages et affiche une pastille en verre (point rouge, temps, Arrêter). Le fichier se télécharge sous le nom `jelly-video.webm`. L'interface n'apparaît pas dans la vidéo. Aucun indice ne s'affiche pendant l'enregistrement.

## Vérifié dans le navigateur

`scripts/review-video-chimera.mjs`, Chrome avec WebGPU :

- `01-chimere-enregistree` : J placé contre le fantôme, puis « Annuler : Devenir une chimère », `data-grafts=1`.
- `02-apres-rechargement` : la composition revient avec sa chimère (`data-grafts=1`).
- `03-enregistrement-video` : la pastille indique « 2,2 s / 15 s » pendant que la chimère marche.
- `04-video-prete` : `jelly-video.webm` téléchargé, 1 430 056 octets (fichier conservé dans ce répertoire).

## Testé sur CPU

- `verify-chimera-document` (15 assertions) : vrai `HybridEngine` et vraie façade. Greffe spontanée, une étape d'annulation, export et import, rechargement immédiat à sa place, annulation puis rétablissement, copie, suppression de l'hôte, validations.
- `verify-video` (13 assertions) : faux `MediaRecorder`. Choix du format, durée, arrêt, limite automatique, annulation, refus explicites.
- Puis `npm run check`.

## Limites

- La vidéo enregistre ce que la page affiche en direct : un onglet masqué ou une machine lente donnent une vidéo saccadée. Elle ne reprend pas le clip déterministe.
- Pas encore de partage natif ni d'aperçu avant téléchargement (plan 012).
