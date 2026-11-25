# Objets posés au sol · correction

26 novembre 2026. Branche `opus/021-objets-poses`, sur `opus/021-recettes-build`.

**Défaut, présent dans `beta/0.1` (`b8a25a3`).** Poser un objet, le ramasser, recharger, en reposer un le même jour : le second disparaît. Reproduit avec deux lampes, il en restait une, sans rien à ramasser. Le compteur `drop-N` repart à 1 au rechargement, alors que la sauvegarde retient `drop-1` parmi les objets ramassés du jour.

**Correction** (`village-session.ts`, partagé) : un identifiant déjà ramassé aujourd'hui n'est pas réutilisé.

**Preuve.** `review-village-put-down` (ajoutée à `--set village`) : rouge sans la correction, verte 2/2 avec. `npm run check` 128/128, build, 203 assets. `village-items`, `village-pockets`, `village-tools`, `village-keyboard`, `game-journey` vertes.

**Non corrigé, à décider.** Un objet posé et laissé au sol n'est gardé qu'en mémoire (`loosePickups`) : un rechargement ou le changement de jour le perd. Le bouton s'appelle « Poser ». Le garder demande un champ de sauvegarde. Lu dans le code, non rejoué.

`--set village` complet non relancé. Non relu.
