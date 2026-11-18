# Suites de la vague 2 — relecture Astra

Branche `codex/020-suites-vague2` à `fb0b432`, changement `e2617ba` depuis `b454060`. Cette base reprend les corrections de voix d’Opus et la relecture de C5. Le diff porte sur les panneaux, l’aide de marche, les règles de navigation, leurs tests et la restitution du booléen de `JellyVoice.play` dans la sonde.

## Constats par priorité

| Priorité | Constat |
| --- | --- |
| P1 | Aucun constat. |
| P2 | Aucun défaut fonctionnel attribué aux quatre corrections de menu. |
| P3 | **Chevauchement de la bulle et du bandeau à 320 px, déjà déclaré par l’auteur.** Sur la capture du dialogue, le titre de la bulle reste lisible mais la date et les commandes derrière sont coupées. Le panneau commence à 38,8 px du haut dans le premier rapport. Le correctif de C7 appartient à une autre branche. |
| P3 | **L’ancien appel à trois arguments de `wheelNext` change de direction avec un inventaire incomplet.** Avec le filet seul, depuis les mains vides, Droite sélectionnait le filet dans le parent. Sur cette branche, `wheelNext('empty', 'ArrowRight', ['net'])` renvoie `empty` et Haut renvoie `net`. Le paramètre `catalogue = owned` place le premier outil possédé en haut. Le jeu transmet explicitement le catalogue et garde le filet à droite. Le point d’entrée réexporté et la sonde navigateur appellent encore la forme courte. Tester un inventaire incomplet par ce point d’entrée préciserait le contrat annoncé dans la note auteur. |

## Navigation de la roue

La sonde CPU Astra explore les quatre directions depuis les mains vides, puis depuis chaque case atteinte. Avec le catalogue complet fourni comme en jeu, tous les outils possédés sont atteignables dans les 15 inventaires non vides des quatre outils, dans les 31 cas avec un cinquième identifiant et dans les 511 cas avec neuf identifiants. Le cinquième outil et les suivants sont synthétiques. Résultats dans `artifacts/020/astra/suites-vague2/navigation.json`.

J’ai aussi comparé la fonction historique de `b454060` et celle qu’exporte `src/ui/tool-wheel.ts` depuis la page du jeu à `fb0b432`. Pour les quatre outils livrés, j’ai essayé chaque inventaire, chaque position détenue ou vide, les quatre flèches, Début, Fin et Échap. Dans l’ordre du catalogue, **84 résultats sur 336 divergent** avec l’appel à trois arguments. En incluant toutes les permutations d’inventaire, le total atteint **752 sur 1 827**. L’appel avec catalogue explicite concorde sur les 1 827 cas. Dans le jeu, avec le filet pour seul outil, Haut garde les mains vides, Droite atteint le filet et Entrée l’équipe dans la sauvegarde. Le contrôle de compatibilité sort à 1 deux fois, GPU à 75 puis 62 %, sans erreur JavaScript ou de rendu. [Filet au clavier](../../../artifacts/020/astra/suites-vague2/compatibilite/2/filet-seul-a-droite.jpg) · [comptages et exemples](../../../artifacts/020/astra/suites-vague2/compatibilite/2/review.json)

## Recettes ciblées

- `village-pockets` et `village-tool-wheel` passent au premier essai. Les trois contrôles des poches confirment le fond opaque `rgb(250, 247, 240)`, l’aide « O outils » et l’absence d’exception pour le cinquième identifiant. Les captures ordinateur et téléphone montrent la grille opaque, la croix à quatre emplacements et les contours de focus.
- `village-dialogue` passe au rejeu. Le premier rapport navigateur a également terminé ses huit étapes, sans erreur JS ni rendu. Le lanceur local Astra a ensuite rendu le code 2, car je l’avais modifié pendant son exécution. Le second passage, lanceur stable, rend 0. La capture à 320 px montre le chevauchement consigné plus haut.
- `c5-controle-codex` passe. Sonde active, 25 départs pour 25 demandes sur le contrôle positif, zéro appel au synthétiseur sous coupure générale, 18 départs pour 19 demandes après reprise. Pendant une phrase coupée, le compteur d’appels reste à 1. Ces nombres décrivent les appels et les oscillateurs.

## Rejeu des deux rouges de l’auteur

**Caméra rouge deux fois, pour deux assertions différentes.** Au premier essai (GPU 74 %), le joueur est visible sur les 942 relevés de ville et les 178 relevés d’île. Le tour atteint 5/6 et 3/4 étapes. Sur la plage, la capture montre un cercle de terrain tramé, `wearing=island-land`. Au second (GPU 73 %), le masque disparaît bien sur la plage et les 4/4 étapes de l’île sont atteintes. La ville reste à 5/6. Les 686 relevés de ville et les 136 relevés d’île gardent tous le joueur visible. Le code de la caméra et sa recette sont identiques au parent. Le défaut de parcours et l’état du masque restent des limites de qualification de cette révision.

**Onglets verts sur cet essai isolé**, 48 s, GPU initial 75 %. Les deux pages sont ouvertes ensemble, le bandeau « Modifié dans un autre onglet » est visible sur la capture et les 123 pépites survivent. Le blocage de chargement d’A2 n’a pas été reproduit ici. Le 28/30 de l’auteur et ses deux replays rouges restent ses résultats.

## Avis et limites

Avis favorable aux quatre corrections ciblées pour les appels utilisés en jeu, avec les deux P3 ci-dessus. La branche conserve une recette caméra rouge. Types racine et packages verts, 115/115 tests CPU du groupe par défaut. Les rapports indépendants sont dans `artifacts/020/astra/suites-vague2/<recette>/<essai>/review.json`. Aucun de ces rapports ne consigne d’erreur JS ou de rendu.

Cadence, écoute qualitative, lecteur d’écran système et manette physique non mesurés. Build de distribution, suite complète, outil supplémentaire rendu et changement d’outil pendant une pêche non vérifiés dans cette relecture.
