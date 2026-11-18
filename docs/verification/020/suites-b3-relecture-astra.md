# Suites de recettes B3 — relecture Astra

Branche `codex/020-relecture-b3` à `0d75dea`, diff de `a54bba2` depuis `opus/020-b3` à `b70e915`. Cette relecture concerne le panneau Décor à 320 px, le helper de placement et ses trois recettes appelantes. Serveur Portly du worktree Astra, port 5275.

## Avis

**Avis favorable au placement sur plateau et à l’attente de la fin d’animation de Décor. Deux réserves P2 sur la recette générale d’ergonomie.** Son adresse par défaut a changé et l’un de ses contrôles valide un dialogue invisible.

| Priorité | Constat |
| --- | --- |
| P1 | Aucun constat. |
| P2 | **Sans URL explicite, la recette d’ergonomie a changé de serveur.** Le parent utilisait `http://127.0.0.1:5273/`. Après la migration vers `review()`, elle reprend le défaut 5282 de `scripts/review-012-helpers.mjs`, ligne 11. La sonde Astra a intercepté le premier `goto` de la commande sans argument et observé `http://127.0.0.1:5282/?decor=salon` avant toute connexion. L’invocation historique peut donc échouer ou examiner une autre révision. Préserver le défaut de cette recette ou rendre son URL obligatoire avec un diagnostic explicite. Les exécutions Chrome de cette relecture ont reçu 5275 explicitement. |
| P2 | **Le contrôle du dialogue à 320 px peut réussir sur un panneau invisible.** Dans le premier passage de la recette commune, l’étape `village-dialogue-320` enregistre gauche, droite et bas à 0 avec zéro petite cible. La capture montre la scène et le pavé, sans bulle. `check()` dans `scripts/village-ergonomie.mjs` accepte un rectangle nul et une liste vide de boutons visibles. Attendre le dialogue attendu et exiger une surface positive avant de qualifier ses cibles. Ce défaut de preuve est présent dans le parent et distinct du contrôle spécifique de Décor. |
| P3 | **La sonde ne démontre pas que sa première ouverture était effectivement ralentie.** Dans `b3-controle-codex.mjs`, `getAnimations().forEach(...)` peut ne trouver aucune animation au moment du clic. Le contrôle des 44 px passe alors sur un panneau déjà stable. Consigner et vérifier la présence d’une animation active au moment d’appliquer le facteur 0,1 permettrait d’attribuer ce résultat au scénario annoncé. |

## Contrôles de la préparation

- Les 100 graines passent le contrôle des chemins et du masque. Au point (−1,935 m, −1,665 m), le plateau est à 0,207 m. Avec l’ancien centre à 0,220 m, le corps se stabilise à 0,0363 m. Avec le centre calculé à 0,307 m, il se stabilise à 0,2433 m et son bas est à 0,2070 m. Le couplage avec le moteur physique vérifie ici le sens du changement.
- L’appel réel à `moveVillagePlayer` dans Chrome atteint le plateau avec la hauteur automatique et avec une hauteur imposée. Un témoin supplémentaire sur les champs du formulaire vérifie aussi que le helper écrit bien 30,7 cm par défaut, 26,7 cm pour une hauteur explicite de 0,267 m et 0,0 cm pour zéro. La capture montre la mascotte sur le terrain supérieur.
- À 320 × 640, les trois ouvertures du contrôle Décor donnent gauche 12, droite 308, bas 628 px et zéro débordement. Aucune cible mesurée sous 44 px. Les assertions des dimensions finales du panneau existent toujours dans `review-ergonomie.mjs`.
- Les deux projets TypeScript passent avec `--noEmit`. Le groupe CPU par défaut passe à **115/115** en 264,7 s, avec trois tests en parallèle.

## Recettes Chrome sur 5275

| Recette | Résultat | Observation |
| --- | --- | --- |
| `b3-controle-codex` | Vert, GPU 66 % | Quatre captures, dont les trois ouvertures de Décor et le placement sur plateau. |
| `ergonomie` | **Rouge deux fois**, GPU 86 puis 80 % | Premier passage, après 25 captures, « Fermer » reste invisible pendant 90 s après le faux succès du dialogue à 320 px. Rejeu isolé, après 20 captures, le dialogue « Aménager » ne s’ouvre pas à 390 px en 90 s. La capture finale montre les poches encore ouvertes sur le banc. Décor est passé à 320 et 390 px dans les deux exécutions. |
| `world-bend` | Vert, GPU 53 % | Neuf captures, 74 à 75 matières, écart géométrique maximal de 0,50 mm. Les vues île courbe et téléphone plat montrent la mascotte au-dessus du terrain. |
| `island` | Vert, GPU 76 % | La marche atteint la prairie puis la plage, le banc persiste au rechargement. Au doigt, le déplacement mesure 15,9 cm vers le nord puis 15,6 cm vers l’est, à une hauteur stable de 0,153 m. Les captures plage et téléphone montrent la mascotte. |
| `game-camera` | Vert, GPU 77 % | La mascotte reste visible sur 10 292 emplacements et sur les 482 relevés en marche. Les six étapes de ville et les quatre de l’île sont atteintes. La plage termine à pleine visibilité, sans objet estompé. |

Les six rapports Chrome, rejeu compris, enregistrent zéro erreur JavaScript et zéro erreur de rendu surveillée. Les rapports, journaux et captures des passages se trouvent dans `artifacts/020/astra/suites-b3/` sur le worktree Astra. Les deux erreurs d’ergonomie figurent dans `ergonomie/1/review.json` et `ergonomie/2/review.json`.

## Témoins sur le dialogue et l’animation

Deux témoins sur `0d75dea` précisent les défauts de vérification avant correction.

- À 390 × 844, une règle CSS limitée à la page de test masque uniquement la bulle. Le vrai dialogue de Guimauve s’ouvre dans le DOM. Sa largeur, sa hauteur et le nombre de boutons visibles valent zéro. La recette appelle tout de même sa capture `village-dialogue-390`. Deux essais isolés donnent le même résultat, GPU à 70 % aux deux départs. La sonde Astra sort à 1 pour signaler ce faux succès. [Capture acceptée](../../../artifacts/020/astra/suites-b3/dialogue-masque/2/dialogue-accepte.jpg) · [mesures du dialogue](../../../artifacts/020/astra/suites-b3/dialogue-masque/2/review.json)
- Dans la première ouverture de Décor, le témoin impose `animation: none` uniquement à ce panneau. Les deux lectures de `getAnimations()` donnent une liste vide et le nom d’animation calculé vaut `none`. La sonde livrée `b3-controle-codex` sort pourtant à 0, GPU à 73 %, et valide les trois mises en page. La capture montre bien le panneau final. Elle ne peut pas établir le ralentissement de la première ouverture. [Lectures des animations](../../../artifacts/020/astra/suites-b3/decor-sans-animation/1/animations-temoin.json) · [première ouverture](../../../artifacts/020/astra/suites-b3/decor-sans-animation/1/decor-0.jpg)

## Non vérifié

Cadence de l’éditeur et du jeu non mesurée. Les GPU relevés avant ces recettes vont de 53 à 86 %. La cause qui empêche le dialogue ou le mode « Aménager » de s’ouvrir reste indéterminée. Pas d’essai sur téléphone physique, de build de distribution ni de suite globale dans cette relecture. Le sol saisonnier et `village-tabs` relèvent de vérifications distinctes. Les deux échecs de chargement `village-tabs` consignés par Codex sur cette branche restent ouverts.
