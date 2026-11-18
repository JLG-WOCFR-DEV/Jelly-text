# Suites de la vague 2 — relecture du correctif de la roue

Révision relue : `codex/020-suites-vague2` à `ba4c5ca`, correctif `57a7851` comparé à `fb0b432`. Recettes et captures sur le serveur Portly Astra, port 5275.

## Avis

**Avis favorable à la correction de la roue.** Le P3 de l’appel historique est levé. Un défaut de qualification de la caméra reste reproductible sur cette branche.

| Priorité | Constat |
| --- | --- |
| P1 | Aucun constat. |
| P2 | **Dans `game-camera`, le dernier arrêt peut compter comme atteint sur une tuile de mer.** Au premier passage, le parcours comptabilise ses dix arrêts. La capture finale de l’île situe pourtant la mascotte sur la tuile de mer (0, 30), à 7,6 cm du point visé, avec le terrain tramé qui la recouvre. La recette accepte une distance de 8 cm avant de contrôler la visibilité sur la plage. Au rejeu vert, la mascotte se trouve sur la tuile de sable (1, 30). Contrôler la tuile et l’appui après stabilisation, à un point intérieur de la plage, puis conserver l’assertion de visibilité. Ce défaut du scénario précède le correctif de la roue. |
| P3 | **Compatibilité de `tool-wheel.ts` rétablie.** Avec le filet seul, Droite sélectionne le filet et Haut garde les mains vides. Les deux signatures du composant retrouvent toutes les destinations historiques vérifiées. Le P3 de chevauchement du dialogue à 320 px a sa correction sur la branche C7. |

## Roue et poches

Le témoin compare, dans Chrome, la fonction exportée par `src/ui/tool-wheel.ts` et celle du parent historique `b454060`. Il essaie les quatre flèches, Début, Fin et Échap depuis les mains vides et chaque outil détenu. Les 16 inventaires possibles des quatre outils donnent 336 cas dans l’ordre du catalogue, et 1 827 en incluant les permutations. Les valeurs du tableau sont des nombres de divergences.

| Appel | Avant, `fb0b432` | Après, `ba4c5ca` |
| --- | ---: | ---: |
| Trois arguments, ordre du catalogue | 84 / 336 | 0 / 336 |
| Trois arguments, tous les ordres | 752 / 1 827 | 0 / 1 827 |
| Quatre arguments, tous les ordres | 0 / 1 827 | 0 / 1 827 |

- **Dans le jeu**, avec le filet pour seul outil, la roue présente deux boutons. Haut laisse le focus sur les mains vides, Droite l’amène sur le filet et Entrée équipe le filet dans la sauvegarde. Le témoin passe au premier essai, GPU à 48 %. [Capture du filet](../../../artifacts/020/astra/suites-vague2-correctif/compatibilite/1/filet-seul-a-droite.jpg) · [résultats détaillés](../../../artifacts/020/astra/suites-vague2-correctif/compatibilite/1/review.json)
- **`village-pockets` et `village-tool-wheel` passent au premier essai**, GPU à 59 et 67 %. Le contrôle du cinquième identifiant passe. Les captures montrent les vingt cases des poches, le contour de focus, la canne choisie et les emplacements de la roue à 320 px. Les deux projets TypeScript et **115/115 tests CPU** passent.
- L’import direct de `src/ui/controls.ts` exige désormais le quatrième argument. L’ancienne sonde Node appelée avec trois arguments et l’inventaire complet renvoyait `net` à droite. Cet import lève maintenant `TypeError: catalogue is not iterable`. Avec le catalogue explicite, il renvoie `net` sur les deux révisions. Les appels recensés dans les tests du dépôt lui passent le catalogue. Le composant `tool-wheel.ts` conserve la forme courte. [Comparaison des deux imports directs successifs](../../../artifacts/020/astra/suites-vague2-correctif/contrat-pur.json)

## Caméra et onglets

| Passage caméra | Premier essai | Rejeu isolé |
| --- | --- | --- |
| Résultat et GPU au départ | **Rouge**, 71 % | **Vert**, 52 % |
| Arrêts et visibilité en marche | 6/6 en ville et 4/4 sur l’île, 447 relevés visibles | 6/6 et 4/4, 401 relevés visibles |
| Position finale (x, y, z), en mètres | (−3,179, 0,037, 0,422), tuile de mer | (−3,148, 0,153, 0,407), tuile de sable |
| Contrôle final | Visibilité brute 0, visibilité après découpe 1, maillage `island-land` découpé | Visibilité brute et après découpe 1, aucun maillage découpé |

Les deux balayages gardent la mascotte visible sur 10 292 emplacements. Le rapprochement avec la grille explique pourquoi les deux mesures finales portent sur deux terrains différents. La cause du déplacement jusqu’en mer reste ouverte. [Premier passage](../../../artifacts/020/astra/suites-vague2-correctif/game-camera/1/02-ile-4.jpg) · [rejeu](../../../artifacts/020/astra/suites-vague2-correctif/game-camera/2/02-ile-4.jpg) · [positions, tuiles et distances](../../../artifacts/020/astra/suites-vague2-correctif/hauteurs-plage.json)

**`village-tabs` passe au premier essai**, GPU à 78 %. Les deux onglets s’ouvrent. Les captures montrent l’avertissement « Modifié dans un autre onglet », puis sa disparition après rechargement, avec les 123 pépites conservées. Le blocage intermittent d’A2 reste ouvert. [Onglet en retard](../../../artifacts/020/astra/suites-vague2-correctif/village-tabs/1/01-onglet-en-retard.jpg)

## Limites

Zéro erreur JavaScript ou de rendu surveillée dans les six passages Chrome, y compris le premier passage caméra. Le 29/30 village est le résultat de Sol. Astra a rejoué les ciblées. Cadence, manette physique, lecteur d’écran système, build de distribution et dialogue à 320 px non vérifiés dans cette reprise. Les rapports et les captures sont dans `artifacts/020/astra/suites-vague2-correctif/` du worktree Astra.
