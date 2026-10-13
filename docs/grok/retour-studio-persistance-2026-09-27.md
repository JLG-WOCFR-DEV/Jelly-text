# Retour — persistance du studio — 27 septembre 2026

Une création nommée dans l’interface se retrouve après rechargement, et un export 2160 a pu être annulé pendant qu’Annuler était vraiment affiché.

## Bibliothèque

« Enregistrer cette composition » ouvrait l’enregistrement tout de suite, sous le nom déjà affiché, et le focus partait sur la page. Le bouton pose maintenant le focus visible sur le nom. La personne saisit « Étude gelée — test U8 », puis enregistre. Le texte dit que la copie est dans ce navigateur, et que le JSON v1 ne garde pas les vitesses instantanées.

Après rechargement du même profil de test, la ligne est là. L’ouvrir remet le nom, le texte `JELLY` et les six objets (`blob`, `J`, `E`, `L`, `L`, `Y`) avec leurs paramètres de matière. Les positions et les vitesses ne sont pas une identité exigée : les vitesses ne sont pas dans le fichier.

Dupliquer, renommer, filtrer, supprimer cette copie et annuler fonctionnent. Liste vide et filtre sans résultat sont deux messages distincts. Après suppression le focus va sur Annuler, puis sur la ligne restaurée. À 390×844 le menu de section ouvre le studio ; le nom, le filtre et les actions de ligne restent atteignables au clavier.

L’export JSON, relu sur disque, est un `jelly-text` version 1. Rechargé après une autre scène, il redonne les mêmes champs sérialisés. Une version 99 et un JSON cassé affichent l’erreur et laissent la composition en cours. Le quota n’a pas été provoqué dans le navigateur : le test simulé montre l’erreur et le bouton d’export JSON.

## Export

Deux essais 2160 sur la scène `JELLY`. Le premier a montré Annuler à 55 ms, statut « Export de l’image… ». Après le clic : « Export annulé. », aucun fichier, le bouton d’export de nouveau utilisable, la scène inchangée. Le second essai est allé au bout : `cancel-attempts/jelly-2160.png`, 2160×2160, signature PNG, « Téléchargement lancé · jelly-2160.png ». Le carré 1080 et le portrait 2160 de la passe précédente n’ont pas été refaits.

## Fichiers

`src/ui/chrome.ts`, `src/ui/library-panel.ts`, `scripts/verify-ui-library.ts`. Rien dans le codec, IndexedDB, le service d’image ou le moteur. `npm run check` : Portly `tmp_30d92b1b`, exit 0. Une relecture des fichiers déjà enregistrés, Portly `tmp_c98eb0f7`, exit 0, confirme l’identité JSON et le PNG 2160×2160, sans nouveau parcours Chrome. Détail : `docs/verification/studio-persistance-2026-09-27.md`.

## Ensuite

Le bouton « Annuler l’export » de l’animation ne s’affiche plus au repos. Dans Chrome, un export réel l’a montré à 69 ms ; le clic a donné « Export annulé. Aucune nouvelle archive complète. », sans fichier, et le focus est revenu sur l’export. L’export suivant a produit `jelly-animation.zip`, 5 126 141 octets, 24 images, 1080 × 788 px. La lecture, l’arrêt et le retour au début laissent la scène `JELLY`. Portly `tmp_1f76bf53`, exit 0.

Téléphone physique, puis un lecteur d’écran. Pas de certification.
