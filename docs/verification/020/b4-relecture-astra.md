# B4 — ombres de contact et raccord ville–île

Relecture de `opus/020-b4` à `892f715`. Le lot `d6b9420` part de B3 à `b70e915`. Note d’Opus, diff, tests CPU et recettes ciblées relus sur le worktree Astra, serveur Portly 5275.

## Avis

**Réserves P2.** Les ombres ancrent la mascotte et les arbres sur la prairie. Le raccord d’octobre tient son seuil à 23 h. Il reste deux bandes de berge sans ombre, un contrôle de banc qui attribue au meuble l’ombre du décor, et un raccord d’hiver qui dépasse le seuil annoncé.

| Priorité | Constat et suite proposée |
| --- | --- |
| P1 | Aucun constat. |
| P2 | **La mascotte perd son ombre sur deux berges sèches.** `groundHeight` dans `packages/world/island.ts`, lignes 259–266, suit le type de la tuile. `landBlocks` découpe pourtant le sol au bord exact du chenal et ajoute deux bandes de berge de 1,8 cm de large, longues de 18 et 99 cm. Aux points (0,459 m, −1,980 m) et (0,459 m, −1,395 m), le vrai `JellyWorld` stabilise la mascotte à 11,7 cm sous les pieds, avec appui. La hauteur renvoyée est `null` et le nombre d’ombres de cette mascotte vaut 0. À 9 cm de la première position, même hauteur physique et une ombre. Utiliser les limites réelles des berges pour départager l’eau et la terre à l’intérieur de ces tuiles. |
| P2 | **La mesure « sous le banc » peut passer quand le banc ne projette aucune ombre.** La recette enregistre son centre à 0,117 m, soit exactement le dessus du terrain. Avec le vrai objet sauvegardé et `solidFromPosition`, le bas du banc est à 0,0914 m. B4 écarte ce solide, car il pénètre de 2,56 cm dans le terrain. À 0,1426 m de hauteur de centre, la même chaîne produit une ombre. Pourtant, la recette officielle trouve 23,27 % de pixels assombris dans sa zone « banc ». La capture situe une canopée et son ombre dans cette zone. Poser le banc à sa hauteur de jeu, dans un espace dégagé, puis faire échouer un témoin sans banc. |
| P2 | **En hiver, le raccord dépasse le seuil de la recette à 23 h.** Sur la même vue ouest, le rapport ville/île passe de 1,003 à 0,932 entre 10 h et 23 h le 22 décembre. Écart de −7,1 %, seuil de 5 %. Le rejeu isolé retrouve −7,1 %. La neige paraît plus bleue que le parvis la nuit et le changement de surface se lit sur les captures. Le critère numérique d’Opus est reproduit en octobre et échoue en décembre. |
| P3 | **La borne CPU de courbure utilise le plus petit intervalle entre rangées de sommets.** À la fin de `scripts/verify-anchoring.ts`, une maille irrégulière avec une grande rangée non découpée pourrait passer grâce à une seule rangée très fine. Utiliser le plus grand intervalle pour vérifier le pire cas. La grille régulière 8 × 8 actuelle donne la même borne dans les deux calculs. |

## Raccord et ombres

Rapport de luminance du parvis à la prairie dans les zones de la recette à l’ouest de la ville. Les écarts relatifs comparent chaque heure à 10 h dans la même saison.

| Saison | 10 h | 23 h | Écart à 23 h | Écart à 6 h 30 | Écart à 18 h 30 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Praliné, 22 octobre | 1,090 | 1,107 | +1,6 % | +6,2 % | +5,8 % |
| Givre, 22 décembre | 1,003 | 0,932 | −7,1 % | +3,6 % | +3,4 % |

- `island-anchoring` passe au premier essai le 22 octobre (GPU 57 %). Ombres actives, 6,52 % du bosquet et 98,81 % de la bande sous le joueur s’assombrissent de plus de six niveaux. Ces pourcentages expriment la fraction de pixels qui franchit le seuil. La variante d’hiver reprend les mêmes positions, prélèvements et assertions aux heures locales de décembre, avec `season=frost` confirmé. Elle sort deux fois à 1 sur le raccord nocturne (GPU 73 % aux deux départs).
- Les deux projets TypeScript passent. Groupe CPU par défaut **116/116**, dont les **15 assertions** de `verify-anchoring`. `world-bend` passe (GPU 77 %). Ses neuf captures couvrent notamment l’île, le téléphone et le toit qui laisse voir la mascotte.
- **Témoin de berge dans le jeu.** Dans `astra-berges/1` (GPU 80 %), les deux captures donnent un centre à 0,153 m et `grounded=1`. L’ombre est absente sur la berge, visible 9 cm plus loin sur le sable. Le compteur global passe de 16 à 17 instances. Le test CPU isole la seule mascotte et confirme le passage de 0 à 1.
- **Témoin de banc absent.** Le même scénario, avec `furniture=0` confirmé par le jeu, termine au vert, GPU 67 %. La zone « sous le banc » mesure encore **23,77 %** de pixels assombris, contre 23,27 % dans la recette livrée.
- **Banc correctement posé.** Dans un espace dégagé, j’ai utilisé la position retournée par la fonction de placement du jeu, (−2,340 m, 0,1426 m, −0,090 m). Les quatre captures avec/sans banc et avec/sans ombres montrent le halo propre au meuble. Le jeu compte 17 instances sans banc et 18 avec. La réserve porte sur la preuve de la recette livrée. [Banc avec ombre](../../../artifacts/020/astra/b4/banc-visible/1/banc-ombres.jpg) · [même banc sans ombre](../../../artifacts/020/astra/b4/banc-visible/1/banc-sans.jpg)
- Un témoin CPU remplace en mémoire la grille par des rangées irrégulières, avec plus de 99 % de la profondeur dans un seul intervalle. Les 15 assertions de `verify-anchoring` passent encore. Aucune modification du fichier produit servi à Chrome.
- `village-keyboard` est rouge au premier passage et vert au rejeu isolé (GPU 72 % les deux fois). La première capture montre les cinq trouvailles déjà ramassées. Après le dépôt, l’invite « Ramasser » manque pendant 90 s, ligne 20. La scène est chargée et la mascotte est visible près du pont. Cette trace situe l’échec en cours de jeu. Elle ne permet pas de l’attribuer au blocage d’initialisation WebGPU d’A2.
- `game-camera` passe au premier essai sur cette branche (GPU 0 % au départ). La mascotte reste visible sur 10 292 emplacements et 416 relevés de marche. Les dix étapes sont atteintes, avec la plage à pleine visibilité et sans objet estompé.

## Réponses à Opus

1. **Neige.** Je garderais l’intensité générale d’après le bosquet à 10 h. Les ombres restent diffuses, la mascotte bleue se détache et le motif de neige demeure lisible. À 23 h, l’ombre sous la mascotte tire vers le brun sur la neige bleue. Je reverrais sa teinte de nuit avant d’en réduire la force sur toute la journée.
2. **Aube et crépuscule.** J’éviterais une correction globale calée sur les 6 % d’octobre. L’écart et même son signe changent selon la saison et l’heure. Pour un raccord valable toute l’année, inclure le témoin d’hiver dans la recette, vérifier un autre passage ville–île, puis ajuster la réponse nocturne des matières si le seuil de 5 % doit être tenu.
3. **Ponts.** Utiliser la surface physique sous les pieds pour les corps mobiles. Au centre des deux ponts, un rayon vertical sur les solides de ville rencontre le tablier à 16,2 cm. Le nouveau calcul renvoie 11,7 cm. Une recherche sous les pieds permettrait aussi de distinguer un personnage sur le tablier de celui qui nage en dessous. Le traitement fixe des arbres et rochers peut continuer à utiliser leur altitude connue.

## Limites et preuves

**Cadence et surcoût propre aux ombres non mesurés.** À 23 h 00, juste avant la mesure envisagée sur la page du jeu, le GPU était à 74 %. La garde est sortie à 75 avant le lancement de la recette. Les passages fonctionnels n’enregistrent aucune erreur JavaScript ni erreur de rendu surveillée. Pas de build de distribution, de suite complète, de mesure du raccord sur les autres côtés de la ville, ni d’essai sur téléphone physique dans cette relecture.

Le premier calcul du banc dans Node s’est arrêté sur l’import d’un asset GLB. Le calcul retenu utilise directement `solidFromPosition`, que `PropMeshes.solids` appelle pour chaque objet du document. Le témoin du banc correctement posé exerce ensuite le jeu dans Chrome.

Les rapports, les mesures et les captures complètes sont sous `artifacts/020/astra/b4/` dans le worktree Astra. [Berge sèche](../../../artifacts/020/astra/b4/astra-berges/1/berge-ombres.jpg) · [témoin à 9 cm](../../../artifacts/020/astra/b4/astra-berges/1/prairie-ombres.jpg) · [raccord d’hiver à 10 h](../../../artifacts/020/astra/b4/hiver/1/04-limite-10h.jpg) · [raccord d’hiver à 23 h](../../../artifacts/020/astra/b4/hiver/1/04-limite-23h.jpg)
