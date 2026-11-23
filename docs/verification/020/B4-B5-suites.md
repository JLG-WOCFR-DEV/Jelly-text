# B4 et B5 — suites de la relecture d'Astra

Auteur : Opus (Claude Opus 5.5), branche `opus/020-b45-suites`, empilée sur `opus/020-b5` (`3f054c1`), 21 novembre 2026. Relectures reprises : [B4](b4-relecture-astra.md) sur `astra/020-relecture-b4` (`6f999f9`), [B5](b5-relecture-astra.md) sur `astra/020-relecture-b5` (`3fb21be`). Contre-relecture attendue : Codex Astra.

Toutes les réserves P2 et P3 sont reprises.

## B4

| Réserve | Correction | Preuve |
| --- | --- | --- |
| **P2 — la mascotte perd son ombre sur deux berges sèches** | `groundHeight` (`packages/world/island.ts`) : dans une tuile de rivière, hors du chenal réel, le sol est celui de la terre voisine, comme dans `landBlocks`. | `verify-anchoring` : chacun des 86 blocs de terre, bandes de berge comprises, a son propre dessus pour sol ; les deux points d'Astra ont un sol. **Rouge sans la correction** (2 blocs sans sol), vert avec. |
| **P2 — le banc de la recette ne projetait rien** | La recette pose le banc à la hauteur du jeu (0,1426 m, la position d'Astra), dans un pré dégagé. Elle compte les pixels que les ombres assombrissent avec le banc **et pas** sur la même vue sans banc. | `island-anchoring` : 0,75 % de l'image assombrie par le seul banc, 0,03 % dans l'autre sens. Image regardée : le banc et son ombre au pied. |
| **P2 — raccord d'hiver à −7,1 % à 23 h** | La neige de l'île s'assombrit avec la nuit, pendant la saison du givre seulement (`SNOW_NIGHT_DIM = 0,08`). Un premier essai, qui relevait plutôt la lumière cuite de la ville la nuit, ne changeait presque rien (+0,2 sur 255) : la nuit, la ville vit à peine de sa lumière cuite. | `island-anchoring` mesure maintenant aussi le 22 décembre : **−4,3 %** à 23 h (seuil 5 %) ; octobre inchangé (+1,6 %). |
| **P2 — le bonbon de la plage flottait au-dessus de son ombre** | Voir ci-dessous : un défaut de la courbure de B2, pas de B4. | `island-anchoring` vérifie que l'ombre du bonbon est à son pied, monde courbé et monde à plat. |
| **P3 — la borne CPU de courbure prenait le plus petit intervalle** | Le plus grand. | `verify-anchoring`, 17 assertions. |

### Le bonbon qui flottait : un défaut de B2

Astra a vu le bonbon immobile à l'écran quand la courbure change, alors que le sol et son ombre bougent. La cause n'est pas l'ombre :

- **three ne renvoie les uniformes d'un objet au GPU que s'il voit une raison de le faire.** Une matière sans aucun nœud parmi ses propriétés, sur un maillage immobile, garde les valeurs de son premier dessin (`NodeMaterialObserver.containsNode`).
- La force de la courbure part de zéro et monte en quelques images. Les arbres et les bonbons de l'île, dessinés pour la première fois à ce moment-là, sont restés **à plat pour toute la partie**. Le sol, lui, a des nœuds (sa couleur peinte) et se met à jour à chaque image.
- La matière portait bien la courbure, et son shader la contenait. Avec une courbure forcée à 1,2, le bonbon restait dans le ciel. Le reconstruire en changeant sa clé de cache (`depthTest`) le faisait se courber, avec la valeur de cet instant, puis il s'y figeait.

**Correction** (`src/graphics/world-bend.ts`) : chaque matière courbée reçoit la force de la courbure comme propriété (`bendNode`). C'est un nœud, donc three rafraîchit ses uniformes à chaque image. Le défaut touchait potentiellement toute matière sans nœud sur un objet immobile, pas seulement l'île. Il figeait aussi le **centre** de la courbure, qui suit la caméra. L'audit de B2 compte les matières qui portent la courbure : il ne pouvait pas le voir.

Coût : ces objets renvoient leurs uniformes à chaque image, comme le reste du décor animé. Non mesuré à part.

Pistes écartées en chemin, chacune essayée dans le jeu : fusionner les instances en maillages fixes ; construire directement des matières à nœuds ; courber la matière avant son premier dessin ; supprimer son ombre portée. Aucune ne change rien. Toutes sont retirées : seule la correction ci-dessus reste.

## B5

| Réserve | Correction | Preuve |
| --- | --- | --- |
| **P2 — dans le Studio, le brouillard du village effaçait la vue d'ensemble** | Ciel et brouillard courts seulement en jeu, en mode exploration (`src/runtime.ts`). Le Studio garde le ciel et le brouillard du décor, comme avant B5. | Par le code : `setSky` reçoit `null` hors du profil de jeu. **Pas de recette de recul dans l'éditeur.** |
| **P2 — le bord du fond marin dessinait une ligne droite au large** | Le fond marin s'étend 3,5 m au-delà de l'île, en bandes de 20 cm du nord au sud : la courbure emporte son bord sous l'horizon, dans le brouillard. | Image regardée depuis la plage nord, à midi : la ligne d'Astra (rangée 156) a disparu. Une autre ligne, plus près du rivage (vers la rangée 310), était déjà sur la capture d'Astra ; elle n'est pas celle qu'Astra a signalée et n'est pas touchée. |
| **P3 — des flocons entraient dans les marches** | Le sol est lu là où le flocon est dessiné, après son oscillation. | `verify-weather` : au bord d'un plateau, sur 120 instants, aucun flocon sous son sol. **Rouge sans la correction** (6 sur 32 340), vert avec. |
| **P3 — le salon calculait une pluie invisible** | Rien n'est placé quand le groupe de la météo est caché. L'allocation d'un vecteur par goutte est retirée. | `verify-weather` : caché, les matrices des gouttes ne changent pas. 25 assertions. |

La recette `village-sky` mesure maintenant la pluie sur le sable seul, à gauche de l'arbre qui occupe le premier plan. Avec la courbure enfin appliquée aux gouttes, celles du lointain descendent vers le sol, et l'ancienne zone (arbre compris) ne changeait plus que de 0,18 % sous la pluie, pour un seuil de 0,2 %. Sur le sable seul : 0,45 % sous la pluie, 0,42 % sous la neige, 0 par temps clair.

## Ce que les preuves établissent

- TypeScript vert.
- `npm test` : **126 tests sur 126** avec un Python qui a Pillow. Le `python3` de Homebrew est passé en 3.14, sans Pillow : `verify-town-bake` et `verify-candy-bake` échouent avec lui, sans rapport avec ce lot ; ils passent avec `/usr/bin/python3`.
- Recettes ciblées vertes : `island-anchoring`, `village-sky`, `world-bend`. GPU de la machine autour de 63 % au départ.
- `--set village` : **31 recettes sur 33** au premier passage, GPU de 74 à 69 %, charge moyenne autour de 8 à 10. Les deux rouges passent seules ensuite (GPU à 52 %) :
  - `world-bend` : « page, context or browser has been closed » pendant une attente, après les vues de la maison courbée et à plat, toutes deux au bon état de courbure. Verte seule.
  - `village-icons` : les portraits des poches comptés avant d'apparaître (aucune image relevée). Ce lot ne touche pas aux poches. Verte deux fois seule.
- Aucun passage complet vert d'un bout à l'autre pour ce lot.

## Ce qui n'est pas couvert

- **Le recul dans le Studio** n'a pas de recette ; la correction est établie par le code.
- **Le raccord d'hiver à −4,3 %** tient le seuil de 5 %, de peu. L'aube et le crépuscule d'octobre restent à 6 % (non corrigés, comme dans B4).
- **La cadence** après la correction de la courbure n'est pas mesurée : certains objets renvoient maintenant leurs uniformes à chaque image.
- **La ligne près du rivage** vers la rangée 310 de la vue nord n'est pas examinée.
- Les ombres des ponts (question 3 de B4) : Astra recommande la surface physique sous les pieds. Pas fait ici.

## Hors de ma zone, déclaré

- `scripts/review-island-anchoring.mjs` et `scripts/review-village-sky.mjs` : zone de Codex, recettes de mes lots.
