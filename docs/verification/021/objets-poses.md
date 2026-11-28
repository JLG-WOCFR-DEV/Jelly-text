# Objets posés au sol · correction

26 novembre 2026. Branche `opus/021-objets-poses`, sur `opus/021-recettes-build`.

**Défaut, présent dans `beta/0.1` (`b8a25a3`).** Poser un objet, le ramasser, recharger, en reposer un le même jour : le second disparaît. Reproduit avec deux lampes, il en restait une, sans rien à ramasser. Le compteur `drop-N` repart à 1 au rechargement, alors que la sauvegarde retient `drop-1` parmi les objets ramassés du jour.

**Correction** (`village-session.ts`, partagé) : un identifiant déjà ramassé aujourd'hui n'est pas réutilisé.

**Preuve.** `review-village-put-down` (ajoutée à `--set village`) : rouge sans la correction, verte 2/2 avec. `npm run check` 128/128, build, 203 assets. `village-items`, `village-pockets`, `village-tools`, `village-keyboard`, `game-journey` vertes.

**Persistance (28 novembre).** Un objet laissé au sol est gardé dans un module de sauvegarde à part, `ground` v1, présent seulement s'il reste quelque chose au sol. Il survit au rechargement et au changement de jour. Un build antérieur garde ce module tel quel (module inconnu) : après un retour arrière, l'objet reparaît au retour sur ce build. 200 objets au plus. Un objet repris quitte le sol. Une référence périmée ne le rend jamais deux fois : défaut trouvé par le test, corrigé.

**Preuve.** `verify-dropped`, 219 assertions : identifiants, usure d'outil, poches pleines, lendemain par le vrai magasin, import, module plus récent, données abîmées, limite. `review-village-put-down` couvre maintenant aussi l'objet laissé, rechargé puis retrouvé le lendemain : 2/2, capture du lendemain regardée.


**Relecture indépendante (28 novembre)**, par un agent sans le contexte de l'auteur. Rien de bloquant. Quatre points corrigés :

1. Un identifiant libéré pouvait être réutilisé. Une ancienne référence aurait alors rendu une seconde lampe et pris la pelle posée depuis sous le même identifiant. `collect` lit désormais l'objet et son usure dans la sauvegarde. Test ajouté.
2. Une usure au-delà de la durabilité rendait l'objet impossible à ramasser. Elle est maintenant refusée à la lecture. Test ajouté.
3. Un double appui sur « Poser » annonçait à tort « trop d'objets au sol ».
4. Une détection dev/build erronée sautait des contrôles en silence. `JELLY_RECIPE_SERVER` déclare le serveur attendu, et une contradiction fait échouer la recette (témoin négatif vérifié). `run-recettes` affiche ce qui n'est pas vérifié.

Après corrections : `npm run check` 129/129, build, 203 assets. `village-put-down`, `village-hand`, `village-pockets` vertes en dev et sur un build HTTPS.

