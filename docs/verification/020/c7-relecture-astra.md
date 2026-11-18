# C7 — relecture Astra du Sucrophone

Branche `codex/020-c7` à `caa3326`, changement C7 `9dbca1f` comparé à `b1aa92f`. C6 et les premiers correctifs de la vague 2 sont déjà dans ce parent. Relecture du diff de l’interface, de la session, des raccourcis, de la feuille de style, du lanceur et des adaptations de recettes. Toutes les exécutions Astra utilisent le port 5275.

## Avis

Le critère des deux gestes est atteint pour les huit destinations. Réserve P2 sur la consultation des recettes à la manette.

| Priorité | Constat et reproduction |
| --- | --- |
| P1 | Aucun constat. |
| P2 | **La manette ouvre les recettes mais laisse la fin de la liste hors de portée.** À 320 × 568 avec 22 recettes connues, le panneau mesure 478 px pour 2 418 px de contenu. Depuis « Retour au Sucrophone », quatre appuis distincts vers le bas alternent entre « Fermer » et « Retour ». Le défilement reste à 0. Un défilement témoin à 1 940 px rend la dernière recette visible. Dans `src/ui/village.ts`, `tabButtons()` ne trouve que ces deux boutons et le gestionnaire d’ArrowDown boucle dessus. Permettre de parcourir le contenu avec la croix ou le stick et vérifier que la dernière recette devient lisible. |
| P3 | **Le bandeau peut sauter une minute en heure réelle.** Dans le jeu, faire avancer l’horloge locale de 08:09 à 08:10 puis à 08:11, en laissant dix images à chaque palier. L’heure affichée reste à 08:09 au deuxième palier puis passe à 08:11. La clé de rafraîchissement utilise `Math.floor(hour * 60)` dans `src/ui/village.ts`, ligne 294. À 08:10, la conversion depuis l’heure fractionnaire donne la même clé qu’à 08:09. Prendre les heures et minutes entières de la même date que celle affichée éliminerait cette collision. |

## Vérifications

| Parcours | Résultat Astra |
| --- | --- |
| `village-phone` | Vert. Les huit destinations s’ouvrent en deux activations à 1440, 390 et 320 px. La case du joueur correspond à la carte, Menu/A/B simulés fonctionnent, le réglage de 23 h survit au rechargement. À 320 px, le bouton mesure 44 px de haut et laisse 8 px au bandeau. |
| `village-dialogue` | Vert. À 320 px, le haut de la bulle est à 294,6 px pour un bas de bandeau à 63,6 px. |
| `village-pockets` et `village-tool-wheel` | Vertes. Les vingt cases, le choix d’un objet, l’outil tenu et le retour à la scène sont exercés. |
| Disposition et liste longue | Les huit applications sont visibles à 320 × 740 et 320 × 568. L’essai de consultation à la croix est rouge. La liste, préparée à partir des vrais identifiants de recettes, contient 22 entrées après validation de la sauvegarde. |

Les neuf captures du téléphone montrent le paysage, les commandes et la carte aux trois largeurs. Les vues de dialogue, de poches et de roue conservent un bandeau lisible et des boutons distincts. Les rapports indépendants se trouvent dans `artifacts/020/astra/c7/<recette>/<essai>/review.json`. La sonde complémentaire est `artifacts/020/astra/c7-disposition.mjs`.

Les deux contrôles TypeScript et 115/115 tests CPU du groupe par défaut passent. Les six recettes officielles sont vertes au premier essai, dont les deux reprises de l’auteur, `village-tools` (import confirmé) et `village-herbarium` (pêche, carte puis retour au salon). Le GPU initial varie de 0 à 82 % selon la recette. Les rapports consignent zéro erreur JavaScript et zéro erreur de rendu. Les captures de l’import et de la carpe au caramel ont été regardées.

Les deux essais isolés de la sonde complémentaire reproduisent le P2 et le P3, GPU initial 72 puis 73 %. Les captures à 568 px montrent les huit commandes, les premières recettes encore à l’écran après quatre appuis, puis les outils situés au bas de la liste après défilement témoin.

Un témoin supplémentaire reproduit le P2 avec **la croix et le stick** sur cette révision. À 320 × 568, j’ai rouvert la liste de 22 recettes pour chaque commande. Le jeu a émis 52 événements `ArrowDown` pour 52 appuis à la croix, puis 52 pour 52 inclinaisons distinctes du stick. Le panneau est resté à 0 px de défilement dans les deux cas. Seuls « Banc en guimauve » et « Lampadaire sucette » ont été entièrement lisibles. Le bandeau affichait aussi 08:09 à 08:10. GPU à 66 % au départ. Ce témoin observe les directions avant leur traitement par le jeu et vérifie chaque ligne visible pendant le parcours. [Croix](../../../artifacts/020/astra/c7/lecture-complete/2/croix-apres-descente.jpg) · [stick](../../../artifacts/020/astra/c7/lecture-complete/2/stick-apres-descente.jpg) · [rapport détaillé](../../../artifacts/020/astra/c7/lecture-complete/2/review.json)

## Limites

Essais dans Chrome, tactile et manette simulés. Lecteur d’écran système, périphériques physiques et cadence en jeu non mesurés. Les 31 recettes du passage complet et le build de distribution sont des résultats de l’auteur. Les deux rouges d’herbier sur la branche C6 restent consignés dans sa propre relecture.
