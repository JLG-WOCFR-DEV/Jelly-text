# C7 — relecture du correctif du Sucrophone

Relecture de `codex/020-c7` à `34c1304`, correctif `22515b7` comparé à `caa3326`. Le diff reprend la garde de focus C6 et le contrôle des portraits. Les vérifications ci-dessous ont tourné sur le serveur Portly du worktree Astra, port 5275.

## Avis

**Avis favorable au correctif.** Le P2 de lecture à la manette et le P3 de l’horloge sont levés. Une finition P3 reste sur le passage du pointeur au clavier.

| Priorité | Constat |
| --- | --- |
| P1 | Aucun constat. |
| P2 | Levé. À 320 × 568, la croix et le stick permettent chacun de lire les 22 recettes à la descente et à la remontée. |
| P3 | Horloge levée. À 08:10, le bandeau affiche bien 08:10 entre les deux minutes adjacentes. |
| P3 | **Après un clic ou un toucher, Tab puis Maj+Tab font perdre la recette en cours.** À 390 × 740, ouvrir les recettes, descendre et toucher « Statue de nounours », treizième ligne. Son cadre apparaît et le navigateur lui donne le focus. Appuyer sur Tab puis Maj+Tab ramène au « Banc en guimauve », première ligne, en haut de la liste. Même résultat à la souris. Si on atteint la statue avec les flèches, les deux touches ramènent bien à la statue. Deux essais isolés reproduisent les trois cas. Dans `src/ui/village.ts`, `focusPanelStop` mémorise la ligne seulement sur les déplacements gérés par le clavier. Synchroniser la ligne de tabulation quand une recette reçoit le focus au pointeur. |

[Statue après toucher](../../../artifacts/020/astra/c7-correctif/focus-mixte/2/doigt-ligne.jpg) · [banc après Tab et Maj+Tab](../../../artifacts/020/astra/c7-correctif/focus-mixte/2/doigt-retour.jpg) · [témoin au clavier](../../../artifacts/020/astra/c7-correctif/focus-mixte/2/clavier-retour.jpg)

## Vérifications

| Parcours | Résultat Astra |
| --- | --- |
| Témoin avant et après | Sur `caa3326`, 52 directions reçues par commande et seules les deux premières lignes entièrement visibles. Sur `34c1304`, les 22 lignes ont été entièrement visibles en descendant puis en remontant, avec chaque commande. Il faut 23 directions depuis « Retour au Sucrophone » pour atteindre l’arrosoir, à 1 940 px de défilement. L’horloge donne 08:09, 08:10, 08:11. |
| `c7-controle-astra` | Vert au premier essai. Quatre appuis à la croix déplacent le focus jusqu’à la clôture, le stick maintenu atteint l’arrosoir. Début, Fin, Tab, Maj+Tab et les deux origines du focus après Échap passent. |
| `village-phone` | Vert au premier essai. Les huit destinations s’ouvrent en deux activations à 1 440, 390 et 320 px. La carte situe le joueur, le réglage de 23 h survit au rechargement et la marche reprend. Le bandeau et le bouton gardent 8 px d’écart à 320 px. |
| Reprise C6 | `c6-controle-focus` et `village-activities` verts au premier essai. Un vrai changement d’onglet conserve l’ammonite et le bouton « Prise suivante ». Deux Échap volontaires conduisent au trilobite puis à Pistache. La vérification des PNG couvre quatre affichages de cartes, dont la fourmi dans l’éditeur et dans le jeu. |
| Pointeur puis clavier | Témoin rouge, code 1 aux deux passages, GPU à 77 puis 74 %. Après le toucher de la statue, un seul élément de recette reste dans le cycle Tab, mais il s’agit du banc. Le défilement passe de 920 à 0 px et le joueur perd sa position de lecture. |

Les deux projets TypeScript et les **115/115 tests CPU** du groupe par défaut passent. Les quatre recettes ciblées de Sol et le parcours indépendant des 22 recettes passent, GPU de 70 à 77 % au départ. Aucun de ces passages ni des deux témoins rouges ne relève d’erreur JavaScript ou WebGPU. Les captures du téléphone, de la liste et des cartes ont été inspectées. [Dernière recette à 320 px](../../../artifacts/020/astra/c7-correctif/c7-controle-astra/1/derniere-recette.jpg) · [bandeau à 08:10](../../../artifacts/020/astra/c7-correctif/lecture-complete/1/heure-0810.jpg) · [ammonite au retour dans l’onglet](../../../artifacts/020/astra/c7-correctif/c6-controle-focus/1/02-apres-changement.jpg)

## Limites

Chrome sur Mac, tactile et manette simulés. Cadence, téléphone et manette physiques, lecture avec un lecteur d’écran système et build de distribution non vérifiés ici. Le passage complet de 31 recettes est celui de Sol. Astra a rejoué les ciblées. Les rapports de cette relecture se trouvent dans `artifacts/020/astra/c7-correctif/` du worktree Astra.
