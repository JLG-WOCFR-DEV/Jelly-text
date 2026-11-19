# B4 — ombres de contact et raccord ville–île

Relecture de `opus/020-b4` à `892f715`. Le lot `d6b9420` part de B3 à `b70e915`. Note d’Opus, diff, tests CPU et recettes ciblées relus sur le worktree Astra, serveur Portly 5275.

## Avis

**Réserves P2.** La mascotte a une ombre sur la prairie, et le raccord d’octobre tient son seuil à 23 h. Quatre défauts subsistent. Deux bandes de berge perdent l’ombre de la mascotte, la recette du banc compte l’ombre du décor, le raccord d’hiver dépasse son seuil et un bonbon paraît flotter au-dessus de son ombre lorsque le monde se courbe.

| Priorité | Constat et suite proposée |
| --- | --- |
| P1 | Aucun constat. |
| P2 | **La mascotte perd son ombre sur deux berges sèches.** `groundHeight` dans `packages/world/island.ts`, lignes 259–266, suit le type de la tuile. `landBlocks` découpe pourtant le sol au bord exact du chenal et ajoute deux bandes de berge de 1,8 cm de large, longues de 18 et 99 cm. Aux points (0,459 m, −1,980 m) et (0,459 m, −1,395 m), `JellyWorld` stabilise la mascotte en appui, les pieds à 0,117 m d’altitude. La hauteur renvoyée est `null` et le nombre d’ombres de cette mascotte vaut 0. À 9 cm de la première position, même hauteur physique et une ombre. Utiliser les limites réelles des berges pour départager l’eau et la terre à l’intérieur de ces tuiles. |
| P2 | **La mesure « sous le banc » peut passer quand le banc ne projette aucune ombre.** La recette enregistre son centre à 0,117 m, soit exactement le dessus du terrain. Avec le vrai objet sauvegardé et `solidFromPosition`, le bas du banc est à 0,0914 m. B4 écarte ce solide, car il pénètre de 2,56 cm dans le terrain. À 0,1426 m de hauteur de centre, la même chaîne produit une ombre. Pourtant, la recette officielle trouve 23,27 % de pixels assombris dans sa zone « banc ». La capture situe une canopée et son ombre dans cette zone. Poser le banc à sa hauteur de jeu, dans un espace dégagé, puis faire échouer un témoin sans banc. |
| P2 | **En hiver, le raccord dépasse le seuil de la recette à 23 h.** Sur la même vue ouest, le rapport ville/île passe de 1,003 à 0,932 entre 10 h et 23 h le 22 décembre. Écart de −7,1 %, seuil de 5 %. Le rejeu isolé retrouve −7,1 %. La neige paraît plus bleue que le parvis la nuit et le changement de surface se lit sur les captures. Le critère numérique d’Opus est reproduit en octobre et échoue en décembre. |
| P2 | **Le bonbon de la plage ouest et son ombre ne suivent pas la même courbure à l’écran.** En haut à droite de la vue plage de `island-ground`, le bonbon paraît suspendu. À caméra fixe, passer de la courbure 0,2 à 0 ramène l’ombre au pied du bonbon. Réactiver la courbure rétablit le décalage. Le défaut concerne l’alignement des deux rendus, même après stabilisation. Vérifier la projection des instances du décor et des disques de `groundDecor` sur cette vue extérieure au bosquet. |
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

## Sol de l’île et salon

- **`island-ground` passe au premier essai**, GPU à 70 % au départ. J’ai regardé les huit captures. Les quatre prairies se distinguent, du vert de juillet au blanc de janvier. Les distances entre leurs couleurs moyennes vont de 13,7 à 48,3 pour un seuil de 8. Sur la plage, 23,68 % des pixels de la zone suivie changent en 0,9 s. Avec la réduction des animations, aucun pixel de cette zone ne franchit le seuil de changement sur les trois intervalles. La recette ne relève aucune erreur JavaScript ou WebGPU. [Prairie en juillet](../../../artifacts/020/astra/b4/island-ground/1/01-prairie-lemon.jpg) · [prairie en janvier](../../../artifacts/020/astra/b4/island-ground/1/01-prairie-frost.jpg)
- **Vérification du bonbon à caméra fixe.** Dans la capture d’hiver officielle, on voit seulement son ombre à droite. Cette disparition ne s’est pas reproduite au lancement isolé. Le décalage sur la plage, lui, se reproduit. Sur cinq vues de 1 280 × 860, le contour rose occupe le même rectangle (x = 1 064–1 145, y = 90–161). Quatorze pixels sous le bonbon, en (1 100, 175), la luminance sur 255 vaut 113 avec la courbure, 183 à plat, puis de nouveau 113 après réactivation. Masquer seulement les ombres de contact donne 177. Le changement de courbure et le retour sont confirmés par l’audit du jeu. La cause exacte dans les matériaux reste à isoler. [Courbure active](../../../artifacts/020/astra/b4/ancrage-decor/1/plage-2-stable.jpg) · [à plat](../../../artifacts/020/astra/b4/ancrage-decor/1/plage-3-a-plat.jpg) · [retour de la courbure](../../../artifacts/020/astra/b4/ancrage-decor/1/plage-4-retour.jpg) · [sans ombres de contact](../../../artifacts/020/astra/b4/ancrage-decor/1/plage-5-sans-ombres.jpg)
- **`salon-basin` passe au premier essai**, GPU à 79 % au départ. Sur les six captures, on suit la mascotte du plancher à l’assise, puis du canapé au bassin et du bassin au parquet. Le jeu la donne en appui à 0,137 m sur le canapé, à 0,094 m au plongeon, puis en appui à 0,036 m hors de l’eau. Aucune erreur JavaScript relevée. Cette recette du salon ne surveille pas la console WebGPU. [Bond sur le canapé](../../../artifacts/020/astra/b4/salon-basin/1/02-bond-sur-assise.jpg) · [plongeon](../../../artifacts/020/astra/b4/salon-basin/1/05-plouf.jpg) · [retour au parquet](../../../artifacts/020/astra/b4/salon-basin/1/06-sortie-du-bassin.jpg)
- **Comparaison directe des ombres du salon avec B3** (`b70e915`). Sur six configurations, les deux versions produisent le même nombre d’instances, avec les mêmes transformations, forces, teintes et états de visibilité. Le témoin couvre le mobilier fixe, la mascotte au sol et en saut, un meuble ajouté sous un éclairage animé, le salon décalé avec bassin et la pièce vide. La géométrie partagée change aussi dans le salon, de 2 à 128 triangles par ombre. Son coût en images par seconde reste non mesuré. [Comparaison CPU](../../../artifacts/020/astra/b4/salon-ombres-avant-apres.json)

## Réponses à Opus

1. **Neige.** Je garderais l’intensité générale d’après le bosquet à 10 h. Les ombres restent diffuses, la mascotte bleue se détache et le motif de neige demeure lisible. À 23 h, l’ombre sous la mascotte tire vers le brun sur la neige bleue. Je reverrais sa teinte de nuit avant d’en réduire la force sur toute la journée.
2. **Aube et crépuscule.** J’éviterais une correction globale calée sur les 6 % d’octobre. L’écart et même son signe changent selon la saison et l’heure. Pour un raccord valable toute l’année, inclure le témoin d’hiver dans la recette, vérifier un autre passage ville–île, puis ajuster la réponse nocturne des matières si le seuil de 5 % doit être tenu.
3. **Ponts.** Utiliser la surface physique sous les pieds pour les corps mobiles. Au centre des deux ponts, un rayon vertical sur les solides de ville rencontre le tablier à 16,2 cm. Le nouveau calcul renvoie 11,7 cm. Une recherche sous les pieds permettrait aussi de distinguer un personnage sur le tablier de celui qui nage en dessous. Le traitement fixe des arbres et rochers peut continuer à utiliser leur altitude connue.

## Cadence sur la page du jeu, 19 novembre

**En qualité équilibrée, les trois scènes du parvis tiennent le budget de 20 ms au p95.** Deux gardes précédentes avaient arrêté le lancement à 74 % puis à 66 % de GPU, code 75. Pour le passage mesuré, IOAccelerator donne 0 % au départ de `village-performance --balanced` et 0 % juste avant chacune des trois scènes. URL du jeu sur le serveur Astra, `/apps/game/`, horloge de rendu native. [Garde à 66 %](../../../artifacts/020/astra/b4/cadence-jeu/1/gpu-avant.json), [rapport de cadence](../../../artifacts/020/astra/b4/cadence-jeu/2/review.json) et [relevés avant et après chaque scène](../../../artifacts/020/astra/b4/cadence-jeu/2/observations-astra.json).

| Scène | Durée | Images | Médiane | p95 | Habitants dehors |
| --- | ---: | ---: | ---: | ---: | ---: |
| [22 octobre, 10 h](../../../artifacts/020/astra/b4/cadence-jeu/2/balanced-jour.jpg) | 180 s | 10 792 | 16,7 ms | 18,4 ms | 10 |
| [22 octobre, 23 h](../../../artifacts/020/astra/b4/cadence-jeu/2/balanced-nuit-calme.jpg) | 180 s | 10 792 | 16,7 ms | 18,1 ms | 0 |
| [29 octobre, festival à 23 h](../../../artifacts/020/astra/b4/cadence-jeu/2/balanced-festival.jpg) | 30 s | 1 800 | 16,7 ms | 18,4 ms | 10 |

Les trois captures montrent la mascotte devant la fontaine. Les lampes sont allumées la nuit et les confettis apparaissent pendant le festival. Après chaque fenêtre chronométrée et sa capture, le diagnostic retrouve le mode exploration, une courbure de 0,2 et deux maillages découpés. Le compteur des ombres de contact vaut 17 de jour, 7 la nuit calme et 17 au festival. Aucune erreur JavaScript ou de rendu relevée.

## Limites et preuves

Le **surcoût propre aux ombres** reste non mesuré. La cadence ci-dessus porte sur le jeu complet, au parvis, en qualité équilibrée. Les qualités automatique et économique, le bosquet, le salon et le téléphone physique restent hors de cette mesure. Les passages fonctionnels n’enregistrent aucune erreur JavaScript ni erreur de rendu surveillée. Pas de build de distribution, de suite complète, de mesure du raccord sur les autres côtés de la ville, ni d’essai sur téléphone physique dans cette relecture.

Le premier calcul du banc dans Node s’est arrêté sur l’import d’un asset GLB. Le calcul retenu utilise directement `solidFromPosition`, que `PropMeshes.solids` appelle pour chaque objet du document. Le témoin du banc correctement posé exerce ensuite le jeu dans Chrome.

Les rapports, les mesures et les captures complètes sont sous `artifacts/020/astra/b4/` dans le worktree Astra. [Berge sèche](../../../artifacts/020/astra/b4/astra-berges/1/berge-ombres.jpg) · [témoin à 9 cm](../../../artifacts/020/astra/b4/astra-berges/1/prairie-ombres.jpg) · [raccord d’hiver à 10 h](../../../artifacts/020/astra/b4/hiver/1/04-limite-10h.jpg) · [raccord d’hiver à 23 h](../../../artifacts/020/astra/b4/hiver/1/04-limite-23h.jpg)
